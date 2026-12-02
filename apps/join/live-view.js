// Patch the game view in place so focused controls keep their native keyboard and selection.
export function updateGameView(root, html) {
  const template = root.ownerDocument.createElement('template');
  template.innerHTML = html;
  patchChildren(root, template.content);
}

function key(node) {
  return node.nodeType === 1
    ? `${node.tagName}:${node.id}:${node.getAttribute('data-subject') ?? ''}`
    : String(node.nodeType);
}

function patchChildren(parent, next) {
  const desiredKeys = new Set(Array.from(next.childNodes, key));
  for (const child of Array.from(parent.childNodes)) {
    if (!desiredKeys.has(key(child))) parent.removeChild(child);
  }
  let cursor = parent.firstChild;
  for (const desired of Array.from(next.childNodes)) {
    let current = cursor;
    while (current && key(current) !== key(desired)) current = current.nextSibling;
    if (!current) {
      parent.insertBefore(desired.cloneNode(true), cursor);
      continue;
    }
    if (current !== cursor) parent.insertBefore(current, cursor);
    if (current.nodeType === 1) {
      for (const attribute of Array.from(current.attributes)) {
        if (!desired.hasAttribute(attribute.name)) current.removeAttribute(attribute.name);
      }
      for (const attribute of Array.from(desired.attributes)) {
        if (current.getAttribute(attribute.name) !== attribute.value)
          current.setAttribute(attribute.name, attribute.value);
      }
      // Values belong to the person typing, not to the latest game snapshot.
      if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(current.tagName))
        patchChildren(current, desired);
    } else if (current.nodeValue !== desired.nodeValue) current.nodeValue = desired.nodeValue;
    cursor = current.nextSibling;
  }
  while (cursor) {
    const nextSibling = cursor.nextSibling;
    parent.removeChild(cursor);
    cursor = nextSibling;
  }
}
