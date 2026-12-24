export function matchesProductTitle(title: string, query: string) {
  return title.toLowerCase().includes(query.trim().toLowerCase());
}
