"""self-check of the delivered file"""
import json,subprocess,numpy as np
r=lambda *a:subprocess.run(a,capture_output=True,check=True).stdout
i=json.loads(r('ffprobe','-v','error','-count_packets','-show_streams','-of','json','final.mp4'))['streams']; v,a=i
assert (v['width'],v['height'],v['r_frame_rate'],v['pix_fmt'],v['nb_read_packets'])==(1080,1080,'60/1','yuv420p','1508'),v
assert abs(float(v['duration'])-754/30)<.02 and abs(float(a['duration'])-754/30)<.05,(v['duration'],a['duration'])
x=np.frombuffer(r('ffmpeg','-v','error','-i','final.mp4','-ac','2','-ar','48000','-f','f32le','-'),np.float32); assert .5<np.abs(x).max()<.99,np.abs(x).max()
f=np.frombuffer(r('ffmpeg','-v','error','-i','final.mp4','-vf','scale=32:32','-pix_fmt','gray','-f','rawvideo','-'),np.uint8).reshape(-1,1024).astype(float); assert len(f)==1508
d=np.abs(np.diff(f,axis=0)).mean(1); m=f.mean(1); still=np.nonzero((d<.01)&(m[1:]<250))[0]; print('identical pairs at',np.nonzero(d<.01)[0],'brightness',m[1:][d<.01].round()); print('audio peak %.3f | frozen pairs outside the white flash %d | black frames %d | size %.1f MB'%(np.abs(x).max(),len(still),(m<1).sum(),int(json.loads(r('ffprobe','-v','error','-show_format','-of','json','final.mp4'))['format']['size'])/1e6)); assert len(still)==0 and (m<1).sum()==0; print('OK')
