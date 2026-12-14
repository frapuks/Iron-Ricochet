/** The logo's three circles on the linen background, shared by the generated PWA icons. */
export function BrandIcon({ size, logoRatio }: { size: number; logoRatio: number }) {
  const logo = Math.round(size * logoRatio);
  return (
    <div style={{ width: size, height: size, display: "flex", alignItems: "center", justifyContent: "center", background: "#FFF8F5" }}>
      <svg width={logo} height={logo} viewBox="0 0 30 30" fill="none">
        <circle cx="15" cy="15" r="13" stroke="#A13923" strokeWidth="2.2" />
        <circle cx="15" cy="15" r="7.5" stroke="#A13923" strokeWidth="2.2" strokeDasharray="3 3" />
        <circle cx="15" cy="15" r="2.5" fill="#A13923" />
      </svg>
    </div>
  );
}
