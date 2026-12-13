// Chỉ chạy `load(el)` khi phần tử hiện trên màn hình (tiết kiệm lượt AI). Không có IntersectionObserver thì chạy ngay.
export function lazyOnVisible(els, load, { IO = globalThis.IntersectionObserver, root = null } = {}) {
  const list = [...els];
  if (!IO) {
    list.forEach((el) => load(el));
    return () => {};
  }
  const done = new WeakSet();
  const io = new IO((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting || done.has(e.target)) continue;
      done.add(e.target);
      io.unobserve(e.target);
      load(e.target);
    }
  }, { root, rootMargin: '0px 0px 120px 0px' });
  list.forEach((el) => io.observe(el));
  return () => io.disconnect();
}
