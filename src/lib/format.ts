// Formatos numéricos en español.

const euros = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });

/** 12.500 € (con 4 cifras no agrupa: «1250 €», regla de es-ES) */
export const formatMoney = (amount: number) => euros.format(amount);

/** 24,5 €/h, o "—" si no hay horas. */
export const formatPerHour = (amount: number | null) => (amount === null ? "—" : `${decimal.format(amount)} €/h`);

/** 2,5 h */
export const formatHours = (hours: number) => `${decimal.format(hours)} h`;

/** "1 tema", "3 temas" */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "hoy", "ayer", "hace 3 días" */
export const agoDays = (days: number) => (days <= 0 ? "hoy" : days === 1 ? "ayer" : `hace ${days} días`);

/** Divide sin reventar con 0: null si no hay divisor. */
export const ratio = (a: number, b: number) => (b > 0 ? a / b : null);
