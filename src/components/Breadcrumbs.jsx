import { libraryHref } from '../router.js';

/* Library › Artist › Song › Edit. "Library" goes back to the library as it
 * was left, with its search and filters; the artist shows that artist's
 * songs. */
export default function Breadcrumbs({ items }) {
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      <ol>
        <li><a href={libraryHref()}>Library</a></li>
        {items.map((item, i) => (
          <li key={i}>
            {item.href && i < items.length - 1 ? <a href={item.href}>{item.label}</a> : <span aria-current={i === items.length - 1 ? 'page' : undefined}>{item.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
