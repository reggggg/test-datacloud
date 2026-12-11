import { cva, type VariantProps } from 'class-variance-authority'
import { LoaderCircle } from 'lucide-react'
import type { ComponentProps } from 'react'
import { cn } from '../../lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-55',
  {
    variants: {
      variant: {
        default: 'bg-[#c54d27] text-white hover:bg-[#a73d1c]',
        outline: 'border border-[#e5e0d5] bg-white text-[#36362e] hover:bg-[#f8f5ee]',
        ghost: 'text-[#65655c] hover:bg-[#f8f5ee]',
        link: 'text-current underline-offset-4 hover:underline',
      },
      size: {
        default: 'min-h-10 px-4',
        icon: 'size-10',
      },
    },
    compoundVariants: [{ variant: 'link', className: 'p-0' }],
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

export function Button({
  className,
  variant,
  size,
  loading = false,
  disabled,
  children,
  ...props
}: ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { loading?: boolean }) {
  return (
    <button
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      {loading && (
        <LoaderCircle size={16} className="loading-spinner shrink-0" aria-hidden="true" />
      )}
      {children}
    </button>
  )
}
