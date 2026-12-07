// Ícones de arquivo e pasta no mesmo desenho: cantos arredondados, dobra no canto e selo do tipo.
const COLORS = { pdf: '#e5352b', docx: '#1f6bff', xlsx: '#12a05c', pptx: '#f2711c', txt: '#6b7280', csv: '#0ea5a4', jpg: '#8b5cf6', xml: '#d97706' };
const LABEL = { pdf: 'PDF', docx: 'DOC', xlsx: 'XLS', pptx: 'PPT', txt: 'TXT', csv: 'CSV', jpg: 'IMG', xml: 'XML' };
export const fileColor = (ext) => COLORS[ext] || '#64748b';
export const TYPE_NAME = { pdf: 'Documento PDF', docx: 'Documento do Word', xlsx: 'Planilha do Excel', pptx: 'Apresentação do PowerPoint', txt: 'Documento de texto', csv: 'Arquivo CSV', jpg: 'Imagem digitalizada', xml: 'Arquivo XML' };

export function FileGlyph({ ext, size = 40 }) {
  const c = fileColor(ext);
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false" className="dh-glyph">
      <path d="M12 4h17l11 11v25a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4z" fill={c} />
      <path d="M29 4l11 11h-7a4 4 0 0 1-4-4z" fill="#fff" fillOpacity=".38" />
      <text x="24" y="37" textAnchor="middle" fontSize="10" fontWeight="800" fill="#fff" fontFamily="Inter,system-ui,sans-serif">{LABEL[ext] || ext.slice(0, 3).toUpperCase()}</text>
    </svg>
  );
}

export function FolderGlyph({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false" className="dh-glyph">
      <path d="M4 12a4 4 0 0 1 4-4h10l4 5h18a4 4 0 0 1 4 4v21a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" fill="#f7b500" />
      <path d="M4 20h40v17a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" fill="#fff" fillOpacity=".3" />
    </svg>
  );
}

export function sortItems(items, key, dir) {
  const sign = dir === 'asc' ? 1 : -1;
  const folders = items.filter((i) => !i.id); const files = items.filter((i) => i.id);
  const byName = (a, b) => a.n.localeCompare(b.n, 'pt-BR', { numeric: true, sensitivity: 'base' });
  const cmp = (a, b) => {
    if (key === 'size') return ((a.s || 0) - (b.s || 0)) || byName(a, b);
    if (key === 'ext') return (a.e || '').localeCompare(b.e || '') || byName(a, b);
    return byName(a, b);
  };
  folders.sort((a, b) => (key === 'name' ? cmp(a, b) * sign : byName(a, b)));
  files.sort((a, b) => cmp(a, b) * sign);
  return [...folders, ...files];
}
