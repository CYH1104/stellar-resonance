import {DRAWING_WIDTH,DRAWING_HEIGHT,type DrawingStroke} from './drawingGame';
export function renderDrawing(canvas:HTMLCanvasElement,strokes:DrawingStroke[]){
  canvas.width=DRAWING_WIDTH;canvas.height=DRAWING_HEIGHT;
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('浏览器无法打开画布。');
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.lineCap='round';ctx.lineJoin='round';
  for(const s of strokes){ctx.strokeStyle=s.color;ctx.fillStyle=s.color;ctx.lineWidth=s.width;ctx.beginPath();const [x,y]=s.points[0];ctx.moveTo(x,y);if(s.points.length===1){ctx.arc(x,y,s.width/2,0,Math.PI*2);ctx.fill();}else{for(const p of s.points.slice(1))ctx.lineTo(...p);ctx.stroke();}}
}
export function drawingImage(strokes:DrawingStroke[]){const canvas=document.createElement('canvas');renderDrawing(canvas,strokes);return canvas.toDataURL('image/png');}
