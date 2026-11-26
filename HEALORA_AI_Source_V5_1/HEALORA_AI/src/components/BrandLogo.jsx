import './BrandLogo.css'
import { BRAND } from '../constants/brand'

// These are the original approved raster images. A white plate protects the
// supplied logo's contrast in dark mode without recolouring or stretching it.
export default function BrandLogo({ variant = 'horizontal', size, decorative = false, className = '', style, ...rest }) {
  const icon = variant === 'icon' || variant === 'transparent'
  const src = variant === 'transparent' ? BRAND.transparentIcon : icon ? BRAND.icon : BRAND.horizontal
  return <span {...rest} className={`brand-logo brand-logo--${icon ? 'icon' : 'horizontal'} ${className}`}
    style={{ ...(size ? { '--brand-logo-size': typeof size === 'number' ? `${size}px` : size } : {}), ...style }}>
    <img src={src} alt={decorative ? '' : icon ? BRAND.name : `${BRAND.name} — ${BRAND.slogan}`}
      width={icon ? 192 : 1973} height={icon ? 192 : 587} decoding="async" draggable="false" />
  </span>
}
