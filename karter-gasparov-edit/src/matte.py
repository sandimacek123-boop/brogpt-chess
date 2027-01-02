import onnxruntime as ort,cv2,numpy as np,sys
s=ort.InferenceSession('models/isnet.onnx',providers=['CPUExecutionProvider']); i=s.get_inputs()[0]; print(i.name,i.shape)
for n,p in (('S1','ref/0019.png'),('S2','ref/0069.png'),('S4','ref/0159.png'),('S5','ref/0211.png'),('S6','ref/0282.png'),('S7','ref/0321.png')):
    im=cv2.cvtColor(cv2.imread(p),cv2.COLOR_BGR2RGB); x=cv2.resize(im,(1024,1024),interpolation=cv2.INTER_CUBIC).astype(np.float32)/255-.5
    y=s.run(None,{i.name:x.transpose(2,0,1)[None]})[0][0,0]; y=(y-y.min())/(y.max()-y.min()); cv2.imwrite(f'assets/{n}_isn.png',(y*255).astype(np.uint8))
