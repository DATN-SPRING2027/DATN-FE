import Image from "next/image";

type BrandLogoProps = {
  className?: string;
  priority?: boolean;
  variant?: "adaptive" | "light" | "mark" | "inverse";
};

const markSource = "/images/logo/continuum-mark.png";

export default function BrandLogo({
  className = "",
  priority = false,
  variant = "adaptive",
}: BrandLogoProps) {
  const eagerLoading = priority ? "eager" : undefined;

  if (variant === "mark") {
    return (
      <Image
        src={markSource}
        alt="Continuum AI"
        width={512}
        height={512}
        sizes="64px"
        className={className}
        loading={eagerLoading}
      />
    );
  }

  if (variant === "inverse" || variant === "light") {
    const textColor = variant === "inverse" ? "text-white" : "text-gray-950";

    return (
      <span className={`inline-flex items-center gap-2 ${className}`}>
        <Image
          src={markSource}
          alt=""
          aria-hidden="true"
          width={512}
          height={512}
          sizes="64px"
          className="h-full w-auto"
          loading={eagerLoading}
        />
        <span
          className={`font-sans text-lg font-semibold tracking-tight ${textColor}`}
        >
          Continuum AI
        </span>
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center ${className}`}>
      <Image
        src="/images/logo/continuum-lockup-light.png"
        alt="Continuum AI"
        width={1200}
        height={273}
        sizes="180px"
        className="h-full w-auto dark:hidden"
        loading={eagerLoading}
      />
      <span className="hidden h-full items-center gap-2 dark:inline-flex">
        <Image
          src={markSource}
          alt=""
          aria-hidden="true"
          width={512}
          height={512}
          sizes="64px"
          className="h-full w-auto"
        />
        <span className="text-lg font-semibold tracking-tight text-white">
          Continuum AI
        </span>
      </span>
    </span>
  );
}
