interface AvatarTextProps {
  name: string;
  className?: string;
}

const AvatarText: React.FC<AvatarTextProps> = ({ name, className = "" }) => {
  // Generate initials from name
  const initials = name
    .split(" ")
    .map((word) => word[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  // Generate a consistent high-contrast color token based on the name (WCAG AA >= 4.5:1)
  const getColorClass = (name: string) => {
    const colors = [
      "bg-brand-100 text-brand-700 dark:bg-brand-500/20 dark:text-brand-300",
      "bg-pink-100 text-pink-700 dark:bg-pink-500/20 dark:text-pink-300",
      "bg-blue-light-100 text-blue-light-700 dark:bg-blue-light-500/20 dark:text-blue-light-300",
      "bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300",
      "bg-success-100 text-success-700 dark:bg-success-500/20 dark:text-success-300",
      "bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300",
      "bg-warning-100 text-warning-700 dark:bg-warning-500/20 dark:text-warning-300",
      "bg-error-100 text-error-700 dark:bg-error-500/20 dark:text-error-300",
    ];

    const index = name
      .split("")
      .reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return colors[index % colors.length];
  };

  return (
    <div
      className={`flex h-10 w-10 ${className} items-center justify-center rounded-full ${getColorClass(
        name,
      )}`}
    >
      <span className="text-sm font-medium">{initials}</span>
    </div>
  );
};

export default AvatarText;
