"""Real-ESRGAN x4 (ncnn, CPU) of the seven plates + the cat picture -> assets/<name>_x4.png"""
import sys,ncnn,numpy as np,cv2
JOBS={'S1':('ref/0019.png',None),'S2':('ref/0069.png',None),'S3':('ref/0514.png',(236,570,96,360)),'S4':('ref/0159.png',None),'S5':('ref/0211.png',None),'S6':('ref/0282.png',None),'S7':('ref/0321.png',None),'cat':('cat.png',None)}
def sr(img,s=4,tile=144,pad=10):
    net=ncnn.Net(); net.opt.num_threads=1; net.load_param('models/resr/models/realesrgan-x4plus.param'); net.load_model('models/resr/models/realesrgan-x4plus.bin')
    im=cv2.copyMakeBorder(img,pad,pad,pad,pad,cv2.BORDER_REFLECT).astype(np.float32)/255; h,w=img.shape[:2]; out=np.zeros((h*s,w*s,3),np.float32)
    for y in range(0,h,tile):
        for x in range(0,w,tile):
            th,tw=min(tile,h-y),min(tile,w-x); t=im[y:y+th+2*pad,x:x+tw+2*pad,::-1].transpose(2,0,1).copy()
            ex=net.create_extractor(); ex.input('data',ncnn.Mat(t).clone()); r=np.array(ex.extract('output')[1]).transpose(1,2,0)[...,::-1]; out[y*s:(y+th)*s,x*s:(x+tw)*s]=r[pad*s:(pad+th)*s,pad*s:(pad+tw)*s]
    return (out.clip(0,1)*255).round().astype(np.uint8)
for n in sys.argv[1:]:
    p,c=JOBS[n]; im=cv2.imread(p); im=im if c is None else im[c[0]:c[1],c[2]:c[3]]; cv2.imwrite(f'assets/{n}_x4.png',sr(im)); print(n,im.shape,flush=True)
