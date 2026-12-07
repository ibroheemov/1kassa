// Money as the app shows it: thin groups of three, then "so‘m".
export const som = (n: number) => `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} so‘m`;
