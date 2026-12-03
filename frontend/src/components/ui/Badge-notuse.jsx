const variants = {
    success:
        'border-emerald-200 bg-emerald-50 text-emerald-700',

    pending:
        'border-orange-200 bg-orange-50 text-orange-700',

    info:
        'border-sky-200 bg-sky-50 text-sky-700',

    review:
        'border-amber-200 bg-amber-50 text-amber-800',

    submitted:
        'border-violet-200 bg-violet-50 text-violet-700',

    danger:
        'border-red-200 bg-red-50 text-red-700',

    neutral:
        'border-slate-200 bg-slate-100 text-slate-600',

    primary:
        'border-eh-primary/20 bg-eh-sky text-eh-primary',

    glass:
        'border-white/60 bg-white/60 text-eh-navy backdrop-blur-md',
};

export default function Badge({
    children,
    variant = 'neutral',
    showDot = false,
    icon = null,
    className = '',
}) {
    return (
        <span
            className={`
                inline-flex items-center gap-1.5
                rounded-full border
                px-3 py-1
                text-xs font-medium
                ${variants[variant] ?? variants.neutral}
                ${className}
            `}
        >
            {showDot && (
                <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-current"
                />
            )}

            {icon && (
                <span aria-hidden="true">
                    {icon}
                </span>
            )}

            {children}
        </span>
    );
}