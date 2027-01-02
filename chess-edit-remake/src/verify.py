"""verify.py REFERENCE FINAL -> asserts the delivery spec, then compares every frame with the reference (report: compare.csv)"""
import sys,json,subprocess as sp,numpy as np
ref,new=sys.argv[1:3]
def probe(p): return {s['codec_type']:s for s in json.loads(sp.check_output(['ffprobe','-v','error','-count_packets','-show_streams','-of','json',p]))['streams']}
def audio(p): return sp.check_output(['ffmpeg','-v','error','-i',p,'-map','0:a','-c','copy','-f','md5','-'])
R,N=probe(ref),probe(new); v,a=N['video'],N['audio']
assert (v['width'],v['height'],v['r_frame_rate'],v['pix_fmt'])==(1440,1440,'60/1','yuv420p'),v
assert int(v['nb_read_packets'])==1137
assert audio(ref)==audio(new),'audio packets differ'
assert abs(float(a['duration'])-float(R['audio']['duration']))<1e-3
assert abs(float(v['start_time'])-float(R['video']['start_time']))<2e-3
def frames(p):
    q=sp.Popen(['ffmpeg','-v','error','-i',p,'-fps_mode','passthrough','-vf','scale=360:360:flags=area','-f','rawvideo','-pix_fmt','gray','-'],stdout=sp.PIPE); return np.frombuffer(q.stdout.read(),np.uint8).reshape(-1,360,360).astype(np.int16)
A,B=frames(ref),frames(new); assert len(A)==len(B)==1137
D=np.abs(A-B); same=(D<=6).mean((1,2)); mae=D.mean((1,2))
# timing: no neighbouring reference frame may match the rendered frame clearly better than its own (scored on the half of the picture that changed least)
off=[]
for i in range(1137):
    m=D[i]<=np.median(D[i]); own=D[i][m].mean()
    for k in (-2,-1,1,2):
        if 0<=i+k<1137 and np.abs(A[i+k]-B[i])[m].mean()<own-.5: off.append((i,k))
np.savetxt('compare.csv',np.c_[np.arange(1137),100*same,mae],fmt=['%d','%.2f','%.3f'],delimiter=',',header='frame,percent_pixels_unchanged,mean_abs_diff',comments='')
print('spec + audio: OK'); print('misaligned frames:',off or 'none')
print('pixels unchanged vs reference: median %.1f%%, min %.1f%% (frame %d)'%(100*np.median(same),100*same.min(),same.argmin())); print('frames identical (>99.5%% of pixels): %d'%(same>.995).sum())
assert not off
