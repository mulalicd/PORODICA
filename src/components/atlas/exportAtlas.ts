import { getNodesBounds, getViewportForBounds, type Node } from 'reactflow';

export interface AtlasCapture {
  dataUrl: string;
  width: number;
  height: number;
}

function downloadDataUrl(dataUrl: string, fileName: string): void {
  const anchor = document.createElement('a');
  anchor.href = dataUrl;
  anchor.download = fileName;
  anchor.click();
}

export async function captureAtlasTree(
  flowElement: HTMLElement,
  nodes: Node[],
  scale: number,
  backgroundColor: string
): Promise<AtlasCapture> {
  if (nodes.length === 0) throw new Error('Nema čvorova za eksport.');
  const bounds = getNodesBounds(nodes);
  const padding = 48;
  const width = Math.max(320, Math.ceil(bounds.width + padding * 2));
  const height = Math.max(240, Math.ceil(bounds.height + padding * 2));
  const viewport = getViewportForBounds(bounds, width, height, 0.1, 4, 0);
  const clone = flowElement.cloneNode(true) as HTMLElement;
  clone.classList.add('atlas-export-clone');
  clone.style.position = 'fixed';
  clone.style.left = '-100000px';
  clone.style.top = '0';
  clone.style.width = `${width}px`;
  clone.style.height = `${height}px`;
  clone.style.overflow = 'hidden';
  clone.style.background = backgroundColor;
  const viewportElement = clone.querySelector<HTMLElement>('.react-flow__viewport');
  if (viewportElement) {
    viewportElement.style.transform = `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`;
  }
  clone
    .querySelectorAll('.react-flow__minimap, .react-flow__controls, .react-flow__panel, .react-flow__attribution')
    .forEach((element) => element.remove());
  document.body.appendChild(clone);
  try {
    const { domToPng } = await import('modern-screenshot');
    const dataUrl = await domToPng(clone, {
      width,
      height,
      scale,
      backgroundColor,
      maximumCanvasSize: 16384,
      filter: (element) =>
        !(element instanceof HTMLElement &&
          element.matches('.react-flow__minimap, .react-flow__controls, .react-flow__panel, .react-flow__attribution'))
    });
    return { dataUrl, width, height };
  } finally {
    clone.remove();
  }
}

export async function exportAtlasPng(
  flowElement: HTMLElement,
  nodes: Node[],
  scale: number,
  backgroundColor: string
): Promise<void> {
  const capture = await captureAtlasTree(flowElement, nodes, scale, backgroundColor);
  downloadDataUrl(capture.dataUrl, 'roots-porodicni-atlas.png');
}

export async function exportAtlasPdf(
  flowElement: HTMLElement,
  nodes: Node[],
  scale: number,
  backgroundColor: string
): Promise<void> {
  const capture = await captureAtlasTree(flowElement, nodes, scale, backgroundColor);
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({
    orientation: capture.width >= capture.height ? 'landscape' : 'portrait',
    unit: 'px',
    format: [capture.width, capture.height],
    compress: true
  });
  pdf.addImage(capture.dataUrl, 'PNG', 0, 0, capture.width, capture.height);
  pdf.save('roots-porodicni-atlas.pdf');
}
