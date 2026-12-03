const variants = {
    primary:
        'bg-eh-primary text-white enabled:hover:bg-eh-primary-hover',

    secondary:
        'bg-eh-secondary text-eh-navy enabled:hover:bg-eh-secondary-hover',

    outline:
        'border border-eh-border bg-white text-eh-text enabled:hover:bg-slate-50',

    ghost:
        'bg-transparent text-eh-primary enabled:hover:bg-indigo-50',

    danger:
        'bg-red-600 text-white enabled:hover:bg-red-700',

    glass:
        'border border-white/60 bg-white/40 text-eh-navy backdrop-blur-xl shadow-eh-glass enabled:hover:bg-white/60',
};

const sizes = {
    sm: 'min-h-9 px-4 py-1.5 text-sm',
    md: 'min-h-11 px-5 py-2 text-sm',
    lg: 'min-h-12 px-7 py-3 text-base',
};

export default function Button({
    children,
    variant = 'primary',
    size = 'md',
    type = 'button',
    loading = false,
    disabled = false,
    fullWidth = false,
    pill = false,
    className = '',
    ...props
}) {
    return (
        <button
            {...props}
            type={type}
            disabled={disabled || loading}
            aria-busy={loading}
            className={`
                inline-flex items-center justify-center gap-2
                font-medium
                transition-colors duration-200
                cursor-pointer
                focus-visible:outline-2
                focus-visible:outline-offset-2
                focus-visible:outline-eh-primary
                disabled:cursor-not-allowed
                disabled:opacity-50
                ${variants[variant] ?? variants.primary}
                ${sizes[size] ?? sizes.md}
                ${fullWidth ? 'w-full' : ''}
                ${pill ? 'rounded-full' : 'rounded-eh-button'}
                ${className}
            `}
        >
            {loading && (
                <span
                    aria-hidden="true"
                    className="
                        h-4 w-4 rounded-full
                        border-2 border-current
                        border-t-transparent
                        motion-safe:animate-spin
                    "
                />
            )}

            {children}
        </button>
    );
}