"""upscale.py GOLD_SCREENSHOT MYSTERY_SCREENSHOT -> assets/{gold,myst}_{src,x4}.png
Crops the artwork out of the 1080x2400 phone screenshots (drops status bar / black padding) and upscales the head 4x (Real-ESRGAN, ncnn, CPU)."""
import sys,ncnn,numpy as np,cv2
def sr(img,s=4,tile=160,pad=12):
    net=ncnn.Net(); net.opt.num_threads=2; net.load_param('models/realesrgan-x4plus.param'); net.load_model('models/realesrgan-x4plus.bin')
    im=cv2.copyMakeBorder(img,pad,pad,pad,pad,cv2.BORDER_REFLECT).astype(np.float32)/255; h,w=img.shape[:2]; out=np.zeros((h*s,w*s,3),np.float32)
    for y in range(0,h,tile):
        for x in range(0,w,tile):
            th,tw=min(tile,h-y),min(tile,w-x); t=im[y:y+th+2*pad,x:x+tw+2*pad,::-1].transpose(2,0,1).copy()
            ex=net.create_extractor(); ex.input('data',ncnn.Mat(t).clone()); r=np.array(ex.extract('output')[1]).transpose(1,2,0)[...,::-1]
            out[y*s:(y+th)*s,x*s:(x+tw)*s]=r[pad*s:(pad+th)*s,pad*s:(pad+tw)*s]
    return (out.clip(0,1)*255).round().astype(np.uint8)
for name,path,(y0,y1,x0,x1) in (('gold',sys.argv[1],(170,410,430,670)),('myst',sys.argv[2],(420,780,600,900))):
    g=cv2.imread(path); assert g is not None and g.shape[:2]==(2400,1080),f'{path}: expected a 1080x2400 screenshot'
    g=g[660:1740]; cv2.imwrite(f'assets/{name}_src.png',g); cv2.imwrite(f'assets/{name}_x4.png',sr(g[y0:y1,x0:x1]))
