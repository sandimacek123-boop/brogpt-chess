"""Shot E (frames 318-359) warped onto its key frame; comp.py takes the temporal median of this as the clean plate. -> tracks/E_stab.npy"""
import cv2,numpy as np
z=np.load('tracks/E.npz')
np.save('tracks/E_stab.npy',np.stack([cv2.warpAffine(cv2.imread(f'ref/{i:04d}.png'),cv2.invertAffineTransform(M),(720,720),flags=cv2.INTER_LINEAR,borderValue=(1,0,1)) for i,M in zip(z['idx'],z['M']) if 318<=i<=359]))
