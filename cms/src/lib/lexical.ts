// Плоский текст → документ Lexical (абзацы по пустым строкам / переводам строк)
export function paragraphsToLexical(text: string) {
  const paras = text.split(/\n+/).map((p) => p.trim()).filter(Boolean)
  return {
    root: {
      type: 'root',
      format: '' as const,
      indent: 0,
      version: 1,
      direction: 'ltr' as const,
      children: paras.map((p) => ({
        type: 'paragraph',
        format: '' as const,
        indent: 0,
        version: 1,
        direction: 'ltr' as const,
        textFormat: 0,
        textStyle: '',
        children: [{ type: 'text', text: p, format: 0, mode: 'normal', style: '', detail: 0, version: 1 }],
      })),
    },
  }
}
