'use client';

import { Camera } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

export default function EvidenceCamera({disabled,accept,onPhoto}:{
  disabled:boolean;accept:string;onPhoto:(photo:File)=>void;
}) {
  const titleId=useId();
  const dialog=useRef<HTMLDialogElement>(null);
  const nativeCapture=useRef<HTMLInputElement>(null);
  const video=useRef<HTMLVideoElement>(null);
  const stream=useRef<MediaStream|null>(null);
  const request=useRef<AbortController|null>(null);
  const [status,setStatus]=useState<'opening'|'ready'|'capturing'|'failed'>('opening');
  const [error,setError]=useState('');

  useEffect(()=>()=>{
    request.current?.abort();
    stream.current?.getTracks().forEach(track=>track.stop());
  },[]);

  function stopCamera() {
    request.current?.abort();
    stream.current?.getTracks().forEach(track=>track.stop());
    stream.current=null;
    if(video.current)video.current.srcObject=null;
  }

  function closeCamera() {
    stopCamera();
    dialog.current?.close();
  }

  async function openCamera() {
    if(!navigator.mediaDevices?.getUserMedia){
      nativeCapture.current?.click();
      return;
    }
    if(!dialog.current||!video.current)return;
    const player=video.current;
    const controller=new AbortController();
    request.current=controller;
    setStatus('opening');
    setError('');
    dialog.current.showModal();

    try {
      const camera=await navigator.mediaDevices.getUserMedia({
        video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},
        audio:false,
      });
      if(controller.signal.aborted){
        camera.getTracks().forEach(track=>track.stop());
        return;
      }
      stream.current=camera;
      player.srcObject=camera;
      await player.play();
      if(!controller.signal.aborted)setStatus('ready');
    } catch(cause) {
      if(controller.signal.aborted)return;
      stopCamera();
      setStatus('failed');
      setError(cause instanceof DOMException&&cause.name==='NotAllowedError'
        ? 'Camera access was blocked. Check your browser permissions or choose files.'
        : 'Could not open a camera. You can choose files instead.');
    }
  }

  function takePhoto() {
    const player=video.current;
    const controller=request.current;
    if(!player||!player.videoWidth||!controller||status!=='ready')return;
    const canvas=document.createElement('canvas');
    const scale=Math.min(1,1920/Math.max(player.videoWidth,player.videoHeight));
    canvas.width=Math.max(1,Math.round(player.videoWidth*scale));
    canvas.height=Math.max(1,Math.round(player.videoHeight*scale));
    const context=canvas.getContext('2d');
    if(!context){
      setError('Could not capture a photo. You can choose files instead.');
      return;
    }
    setStatus('capturing');
    setError('');
    context.drawImage(player,0,0,canvas.width,canvas.height);
    canvas.toBlob(blob=>{
      if(controller.signal.aborted)return;
      if(!blob){
        setStatus('ready');
        setError('Could not capture a photo. Try again or choose files.');
        return;
      }
      closeCamera();
      onPhoto(new File([blob],`evidence-${Date.now()}.jpg`,{type:blob.type}));
    },'image/jpeg',0.88);
  }

  return <>
    <button className="secondary takeEvidencePhoto" type="button" disabled={disabled} aria-haspopup="dialog" onClick={openCamera}>
      <Camera size={16} aria-hidden="true"/> Take photo
    </button>
    <input ref={nativeCapture} type="file" accept={accept} capture="environment" hidden onChange={event=>{
      const photo=event.currentTarget.files?.[0];
      event.currentTarget.value='';
      if(photo)onPhoto(photo);
    }}/>
    <dialog ref={dialog} className="evidenceCameraDialog" aria-labelledby={titleId} onCancel={event=>{
      event.preventDefault();
      closeCamera();
    }}>
      <h2 id={titleId}>Take an evidence photo</h2>
      <video ref={video} className="evidenceCameraPreview" muted playsInline aria-label="Live camera preview" hidden={status==='failed'}/>
      {status==='opening'&&<p role="status">Opening camera…</p>}
      {error&&<p role="alert" className="error">{error}</p>}
      <div className="evidenceCameraActions">
        <button type="button" className="secondary" onClick={closeCamera}>{status==='failed'?'Close':'Cancel'}</button>
        {status!=='failed'&&<button type="button" disabled={status!=='ready'} onClick={takePhoto}>Capture photo</button>}
      </div>
    </dialog>
  </>;
}
