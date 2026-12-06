// Only allow the seven shipped assets; never treat model text as a URL.
const labels = Object.freeze({neutral:'平静', smile:'微笑', thinking:'思考', surprised:'惊讶', guarded:'眼神躲闪', sad:'悲伤', annoyed:'不悦'});
export function portraitLabel(emotion) { return Object.hasOwn(labels, emotion) ? labels[emotion] : labels.neutral; }
export function portraitUrl(emotion, directory, extension='png') { return directory.replace(/\/$/,'')+'/'+encodeURIComponent(portraitLabel(emotion))+'.'+extension; }
