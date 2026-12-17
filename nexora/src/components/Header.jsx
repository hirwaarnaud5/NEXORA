const WAVES = {
  // Wave rises from the bottom left to the right. Text sits top left.
  bottom: [
    ["#163A67", 0.96, "M0 150 C200 200 380 150 560 100 C700 60 860 40 1000 70 L1000 120 C860 100 700 110 560 150 C380 200 200 210 0 175 Z"],
    ["#347FB9", 0.9, "M420 110 C560 20 760 0 1000 40 L1000 90 C800 60 620 70 420 110 Z"],
    ["#F2C94C", 0.96, "M500 150 C640 90 820 60 1000 95 L1000 135 C840 110 660 130 500 170 Z"],
    ["#F6D96B", 0.96, "M720 90 C820 55 920 55 1000 75 L1000 100 C920 85 820 90 740 120 Z"],
  ],
  // Big hump on the left, band along the bottom. Text sits top right.
  hump: [
    ["#163A67", 0.96, "M0 200 C40 60 200 20 330 60 C480 100 640 150 1000 130 L1000 200 Z"],
    ["#347FB9", 0.92, "M0 200 C60 120 260 110 420 150 C580 190 800 170 1000 160 L1000 200 Z"],
    ["#F2C94C", 0.96, "M300 200 C450 130 650 140 1000 150 L1000 200 Z"],
    ["#F6D96B", 0.96, "M600 160 C760 140 900 130 1000 135 L1000 160 C900 150 760 165 640 185 Z"],
  ],
  // Wave hangs from the top edge. Text sits bottom left.
  top: [
    ["#F6D96B", 0.96, "M0 0 L1000 0 L1000 45 C800 65 500 140 200 75 C120 55 60 35 0 15 Z"],
    ["#347FB9", 0.92, "M0 0 C200 60 400 110 650 70 C800 45 900 40 1000 55 L1000 0 Z"],
    ["#163A67", 0.96, "M450 0 L1000 0 L1000 95 C800 70 620 80 450 0 Z"],
    ["#F2C94C", 0.96, "M520 0 L1000 0 L1000 60 C820 50 640 40 520 0 Z"],
    ["#5AA0D1", 0.86, "M600 0 L900 0 C850 30 700 30 600 0 Z"],
  ],
};

export default function Header({
  title = "Vector Header",
  subtitle = "sample text here",
  variant = "bottom", // "bottom" | "hump" | "top"
  children, // optional extra content, e.g. navigation, placed next to the title
}) {
  const waves = WAVES[variant] ?? WAVES.bottom;
  return (
    <header className={`wave-header wave-header--${variant}`}>
      <svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        {waves.map(([fill, opacity, d], i) => (
          <path key={i} d={d} fill={fill} fillOpacity={opacity} />
        ))}
      </svg>
      <div className="wave-header__text">
        <div className="wave-header__identity">
          <img
            className="wave-header__logo"
            src="/nexora-app-icon-192.png"
            alt=""
            width="44"
            height="44"
          />
          <div className="wave-header__brand">
            <h1 className="wave-header__title">{title}</h1>
            {subtitle && <p className="wave-header__sub">{subtitle}</p>}
          </div>
        </div>
        {children && <div className="wave-header__actions">{children}</div>}
      </div>
    </header>
  );
}