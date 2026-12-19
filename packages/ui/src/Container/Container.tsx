import type { HTMLAttributes } from 'react';
import styles from './Container.module.css';

export type ContainerWidth = 'narrow' | 'default' | 'wide';

export interface ContainerProps extends HTMLAttributes<HTMLDivElement> {
  width?: ContainerWidth;
}

export function Container({ width = 'default', className, children, ...rest }: ContainerProps) {
  const widthClass = width === 'narrow' ? styles.narrow : width === 'wide' ? styles.wide : '';
  return (
    <div className={[styles.container, widthClass, className ?? ''].filter(Boolean).join(' ')} {...rest}>
      {children}
    </div>
  );
}
