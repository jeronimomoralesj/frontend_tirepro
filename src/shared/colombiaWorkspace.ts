const colombiaOnlyDashboard = new Set([
  "distribuidor", "analistadist", "pedidosdist", "desechosdist", "clientes",
  "vehiculodist", "buscardist", "agregardist", "catalogodist", "ventasdist",
  "catalogosku", "marketplace", "admin",
]);

export function isColombiaOnlyDashboard(path: string): boolean {
  const [, dashboard, section] = path.toLowerCase().split("/");
  return dashboard === "dashboard" && colombiaOnlyDashboard.has(section);
}
