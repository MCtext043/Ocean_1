import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import './button.css'

type Variant = 'primary' | 'secondary' | 'ghost'
type Size = 'sm' | 'md' | 'lg'

type CommonProps = {
  children: ReactNode
  variant?: Variant
  size?: Size
  className?: string
  onClick?: () => void
  disabled?: boolean
}

type ButtonAsButtonProps = CommonProps & ComponentPropsWithoutRef<'button'> & { to?: undefined }
type ButtonAsLinkProps = CommonProps & { to: string }

export function Button(props: ButtonAsButtonProps | ButtonAsLinkProps) {
  const { variant = 'secondary', size = 'md', className, children } = props
  const cn = ['btn', `btn-${variant}`, `btn-${size}`, 'focus-ring', className ?? '']
    .join(' ')
    .trim()

  if ('to' in props && props.to) {
    return (
      <Link to={props.to} className={cn} onClick={props.onClick}>
        {children}
      </Link>
    )
  }

  const { onClick, disabled, ...rest } = props
  return (
    <button type="button" className={cn} onClick={onClick} disabled={disabled} {...rest}>
      {children}
    </button>
  )
}

