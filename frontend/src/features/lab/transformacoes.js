// Transformações didáticas aplicadas no navegador (canvas) antes do recorte facial.

export const TRANSFORMACOES = [
  {
    id: "original",
    rotulo: "Original",
    resumo: "Sem degradação extra: mostra como a IA reage ao vídeo com boa nitidez.",
  },
  {
    id: "compressao_forte",
    rotulo: "Compressão forte (WhatsApp)",
    resumo: "Simula um vídeo reenviado várias vezes: menos pixels e compressão JPEG pesada.",
  },
  {
    id: "desfoque",
    rotulo: "Desfoque",
    resumo: "Simula câmera fora de foco ou movimento rápido durante a gravação.",
  },
  {
    id: "rosto_pequeno",
    rotulo: "Rosto pequeno",
    resumo: "Simula a pessoa longe da câmera, deixando poucos pixels na região do rosto.",
  },
];

function carregarImagem(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Não foi possível decodificar o quadro comprimido."));
    img.src = dataUrl;
  });
}

/**
 * Aplica a transformação selecionada em um canvas fora da tela, antes do recorte facial.
 * Retorna { canvas, qualidadeJpeg } para uso na detecção MediaPipe e no cropFace.
 */
export async function aplicarTransformacao(video, transformacao) {
  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 360;

  const canvas = document.createElement("canvas");
  canvas.width = vw;
  canvas.height = vh;
  const ctx = canvas.getContext("2d");

  if (transformacao === "compressao_forte") {
    // 1. Reduz drasticamente a resolução e aplica compressão JPEG intensa (efeito WhatsApp)
    const fator = Math.min(1, 160 / Math.max(vw, vh));
    const sw = Math.max(64, Math.round(vw * fator));
    const sh = Math.max(48, Math.round(vh * fator));

    const mini = document.createElement("canvas");
    mini.width = sw;
    mini.height = sh;
    const mctx = mini.getContext("2d");
    mctx.drawImage(video, 0, 0, sw, sh);

    const comprimidoUrl = mini.toDataURL("image/jpeg", 0.1);
    const img = await carregarImagem(comprimidoUrl);

    ctx.imageSmoothingEnabled = true;
    ctx.filter = "blur(1.4px)";
    ctx.drawImage(img, 0, 0, vw, vh);
    ctx.filter = "none";

    return { canvas, qualidadeJpeg: 0.16 };
  }

  if (transformacao === "desfoque") {
    ctx.filter = "blur(8px)";
    ctx.drawImage(video, 0, 0, vw, vh);
    ctx.filter = "none";
    return { canvas, qualidadeJpeg: 0.72 };
  }

  if (transformacao === "rosto_pequeno") {
    // Reduz a cena no centro para que o lado do rosto fique abaixo do limiar mínimo (< 80 px)
    ctx.fillStyle = "#141c20";
    ctx.fillRect(0, 0, vw, vh);
    const escala = 0.24;
    const dw = Math.max(80, Math.round(vw * escala));
    const dh = Math.max(60, Math.round(vh * escala));
    const dx = Math.round((vw - dw) / 2);
    const dy = Math.round((vh - dh) / 2);
    ctx.drawImage(video, dx, dy, dw, dh);
    return { canvas, qualidadeJpeg: 0.75 };
  }

  // "original"
  ctx.drawImage(video, 0, 0, vw, vh);
  return { canvas, qualidadeJpeg: 0.78 };
}
