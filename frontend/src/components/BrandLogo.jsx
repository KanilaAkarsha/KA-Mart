export default function BrandLogo({ className = "" }) {
  return (
    <img
      src="/ka-mart-logo.svg"
      alt="KA Mart - Your One Stop Shopping Store"
      className={`object-contain ${className}`}
    />
  );
}
