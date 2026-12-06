"""Offline asset preparation; requires Pillow, numpy, opencv-python and ffmpeg."""
import argparse, math, shutil, subprocess
from pathlib import Path
import cv2, numpy as np
from PIL import Image

p=argparse.ArgumentParser();p.add_argument('sample',type=Path);p.add_argument('--out',type=Path,default=Path('public/presets'));p.add_argument('--ffmpeg',default='ffmpeg');args=p.parse_args();args.out.mkdir(parents=True,exist_ok=True)
W,H=1280,720; fps,N=24,192
# A section through the diorama consists of an elliptical cap and a descending cliff.
# Backproject each art texel onto that surface; distant fog has zero parallax.
y,x=np.mgrid[0:H,0:W].astype(np.float32);cx,cy,rx,ry=.49*W,.514*H,.337*W,.165*H
u=(x-cx)/rx;v=(y-cy)/ry
front=np.sqrt(np.maximum(0,1-u*u));depth=np.clip(v,-front,front);top=np.minimum(v,front)
# Mountain slopes sit above the nominal cap: local uplift offsets inferred depth.
left=np.exp(-((u+.45)/.43)**2);crest=left*np.exp(-((v+.59)/.85)**2);depth=np.minimum(front,depth+.22*crest)
r=np.sqrt(u*u+np.minimum(0,v)**2);edge=np.clip((1.19-r)/.15,0,1);bottom=np.clip((.92*H-y)/(.17*H),0,1);weight=edge*bottom;weight=weight*weight*(3-2*weight)
for d,n in enumerate('一二三四五六',1):
 src=next((args.sample/'图').glob(f'第{n}天*.png')); im=Image.open(src).convert('RGB').resize((W,H),Image.Resampling.LANCZOS);im.save(args.out/f'day{d}.webp',quality=94,method=6)
 dest=args.out/f'day{d}.mp4'
 if d>3:
  shutil.copyfile(next((args.sample/'视频').glob(f'第{n}天*.mp4')),dest);continue
 frame=np.array(im); proc=subprocess.Popen([args.ffmpeg,'-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(fps),'-i','pipe:0','-an','-c:v','libx264','-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-g','6','-keyint_min','6','-sc_threshold','0','-movflags','+faststart',str(dest)],stdin=subprocess.PIPE)
 # Invert the forward projected displacement on a coarse mesh each frame;
 # remap original pixels (not previous frames), avoiding accumulated resampling.
 step=4; sw,sh=W//step,H//step
 def small(a):return cv2.resize(a,(sw,sh),interpolation=cv2.INTER_AREA)
 X,Y=np.meshgrid(np.arange(sw,dtype=np.float32),np.arange(sh,dtype=np.float32));u0,z,w=map(small,[u,depth,weight]);cv2.setNumThreads(3)
 for i in range(N):
  t=i*2*math.pi/N; ang=math.radians(20)*math.sin(t);c,s=math.cos(ang),math.sin(ang);pitch=math.radians(2.2)*(1-math.cos(t));elev=math.asin(ry/rx);sl=math.sin(elev+pitch);cl=math.cos(elev+pitch)
  dx=rx*((c-1)*u0+s*z)*w/step
  h0=small(y-cy-ry*depth);dy=(rx*sl*(-s*u0+c*z)-ry*z+h0*(cl/math.cos(elev)-1))*w/step
  ax,ay=X,Y
  for j in range(6):
   ax,ay=X-cv2.remap(dx,ax,ay,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE),Y-cv2.remap(dy,ax,ay,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
  mx=x+cv2.resize((ax-X)*step,(W,H),interpolation=cv2.INTER_CUBIC);my=y+cv2.resize((ay-Y)*step,(W,H),interpolation=cv2.INTER_CUBIC)
  proc.stdin.write(cv2.remap(frame,mx,my,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT101).tobytes())
 proc.stdin.close();assert proc.wait()==0;print('Rendered',dest,flush=True)
