export function deliveryMoney(value: string | null) {
  if (value===null) return 'No spend recorded';
  const [whole,fraction=''] = value.split('.');
  const formatted = new Intl.NumberFormat('en-IN').format(BigInt(whole));
  return `₹${formatted}.${fraction.padEnd(2,'0')}`;
}

export function deliveryTime(value: string | number | null) {
  if (value===null) return 'No time logged';
  const minutes = BigInt(value);
  const hours = new Intl.NumberFormat('en-IN').format(minutes/60n);
  return minutes%60n ? `${hours} h ${minutes%60n} min` : `${hours} h`;
}

export function deliveryDate(value: string) {
  return new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(`${value}T00:00:00Z`));
}
