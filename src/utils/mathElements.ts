/** One rendered equation per outer MathML root, even with nested math tags. */
export function collectTopLevelMath(root: ParentNode): Element[] {
  return Array.from(root.querySelectorAll('math')).filter((element) => !element.parentElement?.closest('math'));
}
