"""self-check of the delivered file"""
import json,subprocess,numpy as np
r=lambda *a:subprocess.run(a,capture_output=True,check=True).stdout
v=json.loads(r('ffprobe','-v','error','-count_packets','-select_streams','v','-show_streams','-of','json','final.mp4'))['streams'][0]
assert (v['width'],v['height'],v['r_frame_rate'],v['pix_fmt'],v['nb_read_packets'])==(1080,1080,'60/1','yuv420p','1508'),v
md5=lambda f:r('ffmpeg','-v','error','-i',f,'-map','0:a','-c','copy','-f','md5','-'); assert md5('final.mp4')==md5('in.mp4'),'sound differs from the original'
f=np.frombuffer(r('ffmpeg','-v','error','-i','final.mp4','-vf','scale=32:32','-pix_fmt','gray','-f','rawvideo','-'),np.uint8).reshape(-1,1024).astype(float); m=f.mean(1); assert len(f)==1508
white=np.nonzero(m>250)[0]; assert len(white) and white.min()>=753 and white.max()<=758,white      # one white flash, between the passes
assert (m[2:]>1).all(); print('OK, sound identical to the original, white frames',white)
