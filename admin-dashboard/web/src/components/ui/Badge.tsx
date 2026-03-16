import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "../../lib/utils"

const badgeVariants = cva(
    "inline-flex items-center rounded-sm border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2",
    {
        variants: {
            variant: {
                default:
                    "border-transparent bg-primary text-white hover:bg-primary-hover",
                secondary:
                    "border-transparent bg-surface-elevated text-text-secondary hover:bg-surface-elevated/80",
                destructive:
                    "border-transparent bg-danger text-white hover:bg-danger/80",
                outline: "text-text-primary border-border",
                success: "border-transparent bg-success/15 text-success hover:bg-success/25",
                warning: "border-transparent bg-warning/15 text-warning hover:bg-warning/25",
            },
        },
        defaultVariants: {
            variant: "default",
        },
    }
)

export interface BadgeProps
    extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> { }

function Badge({ className, variant, ...props }: BadgeProps) {
    return (
        <div className={cn(badgeVariants({ variant }), className)} {...props} />
    )
}

// eslint-disable-next-line react-refresh/only-export-components
export { Badge, badgeVariants }
