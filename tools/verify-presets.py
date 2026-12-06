"""Decode each frame and poster, check orbit motion, and optionally check the originals."""
from pathlib import Path
import argparse, hashlib
import cv2,numpy as np
from PIL import Image
p=argparse.ArgumentParser();p.add_argument('assets',type=Path);p.add_argument('--sample',type=Path);args=p.parse_args()
for d,n in enumerate('一二三四五六',1):
 path=args.assets/f'day{d}.mp4'; cap=cv2.VideoCapture(str(path));nominal=int(cap.get(cv2.CAP_PROP_FRAME_COUNT));fps=cap.get(cv2.CAP_PROP_FPS);count=0; frames={}
 while True:
  ok,im=cap.read()
  if not ok:break
  if count in [0,1,nominal//4,3*nominal//4,nominal-1]:frames[count]=cv2.resize(im,(320,180),interpolation=cv2.INTER_AREA).astype(np.float32)
  count+=1
 cap.release();assert nominal==count and fps>0 and count>20,(path,nominal,count)
 diff=lambda a,b:abs(frames[a]-frames[b]).mean()
 assert diff(0,nominal//4)>.4
 poster=Image.open(args.assets/f'day{d}.webp');poster.load();assert poster.format=='WEBP' and poster.size==(1280,720)
 if d<=3:assert diff(0,count-1)<max(1.6,3*diff(0,1))
 if d>=4 and args.sample:
  orig=next((args.sample/'视频').glob(f'第{n}天*.mp4'));assert hashlib.file_digest(path.open('rb'),'sha256').digest()==hashlib.file_digest(orig.open('rb'),'sha256').digest()
 print(f'day{d}: {count} frames / {fps:.2f} fps; {count/fps:.2f}s; {(path.stat().st_size/1048576):.2f} MiB; quarter-frame MAE {diff(0,count//4):.2f}; poster OK')