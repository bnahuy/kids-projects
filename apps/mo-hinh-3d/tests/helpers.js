/** Kiểm tra SVG/HTML cân thẻ, không có NaN/undefined. */
export function checkMarkup(svg) {
  if (/NaN|undefined|Infinity|\[object/.test(svg)) throw new Error('markup chứa giá trị lỗi: ' + (svg.match(/.{20}(NaN|undefined|Infinity|\[object).{20}/) || [''])[0]);
  const stack = [];
  const re = /<(\/?)([a-zA-Z][\w:-]*)([^<>]*?)(\/?)>/g;
  let m;
  while ((m = re.exec(svg))) {
    const [, close, name, , self] = m;
    if (self) continue;
    if (close) {
      const top = stack.pop();
      if (top !== name) throw new Error(`thẻ đóng </${name}> không khớp <${top}>`);
    } else stack.push(name);
  }
  if (stack.length) throw new Error('thẻ chưa đóng: ' + stack.join(','));
  return true;
}
