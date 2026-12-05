export default function BrandLogo({ size = "md" }) {
  const imgSize = size === "lg" ? "w-11 h-11" : "w-10 h-10";
  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        className={`inline-flex items-center justify-center ${imgSize} rounded-md bg-surface-container-lowest border border-outline-variant overflow-hidden shrink-0 p-0.5`}
      >
        <img
          src="/images/logo2.png"
          alt="Swasthik logo"
          className="w-full h-full object-contain scale-125"
        />
      </span>
      <span className="font-headline text-title-lg text-on-surface">Swasthik</span>
    </span>
  );
}
