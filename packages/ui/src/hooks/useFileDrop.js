import { useRef, useState } from 'react';

/** Only dragged files are ours: a dragged link or text still drops into an input as usual. */
const draggingFiles = (event) => [...(event.dataTransfer?.types ?? [])].includes('Files');

/**
 * Drop files on any element (and nothing else: text and links still drop into the inputs inside it).
 *   const drop = useFileDrop({ onFiles: (files) => …, disabled })
 *   <div {...drop.props} className={drop.isOver ? 'ring-2' : ''}>…</div>
 * Nested drop zones work: the innermost one takes the files (the event stops there).
 */
export function useFileDrop({ onFiles, disabled = false }) {
  const [isOver, setIsOver] = useState(false);
  const depth = useRef(0);

  const props = {
    onDragEnter(event) {
      if (!draggingFiles(event) || disabled) return;
      event.preventDefault();
      event.stopPropagation();
      depth.current += 1;
      setIsOver(true);
    },
    onDragOver(event) {
      if (!draggingFiles(event) || disabled) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = 'copy';
    },
    onDragLeave(event) {
      if (!draggingFiles(event)) return;
      event.stopPropagation();
      depth.current = Math.max(0, depth.current - 1);
      if (!depth.current) setIsOver(false);
    },
    onDrop(event) {
      if (!draggingFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      depth.current = 0;
      setIsOver(false);
      if (!disabled && event.dataTransfer.files?.length) onFiles([...event.dataTransfer.files]);
    },
  };

  return { props, isOver };
}

/** The image files of a paste (screenshots, photos copied from a folder) — [] when it is text. */
export function pastedImages(event) {
  return [...(event.clipboardData?.files ?? [])].filter((file) => file.type?.startsWith('image/') || /\.(heic|heif|jfif)$/i.test(file.name ?? ''));
}
