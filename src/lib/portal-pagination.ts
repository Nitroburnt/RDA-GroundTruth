export const PORTAL_PAGE_SIZE=20;

export function pageNumber(value:unknown) {
  const parsed=Number(value);
  return Number.isSafeInteger(parsed)&&parsed>0&&parsed<=100000 ? parsed : 1;
}
