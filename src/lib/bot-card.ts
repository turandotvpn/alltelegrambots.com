// Хелперы карточек ботов: аватар, инициалы, ссылки.
export function avatarUrl(username: string): string {
  return `https://t.me/i/userpic/320/${username}.jpg`;
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).slice(0, 2);
  return words.map((w) => w[0]!.toUpperCase()).join("") || "B";
}

export function displayName(name: string | null, username: string): string {
  const n = (name ?? "").trim();
  if (!n || n.toLowerCase() === username.toLowerCase() || /^you can contact/i.test(n)) return username;
  return n;
}

export function cleanDescription(descr: string | null, username: string): string {
  const d = (descr ?? "").trim();
  if (!d) return "";
  // t.me-заглушка для аккаунтов без описания
  if (/^you can contact @/i.test(d)) return "";
  return d;
}
