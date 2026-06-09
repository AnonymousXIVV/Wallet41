import React, { useEffect, useId, useRef } from 'react';

export default function Dropdown({
  trigger,
  open,
  onOpenChange,
  children,
  className = '',
  align = 'right',
}) {
  const menuId = useId();
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        onOpenChange?.(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open, onOpenChange]);

  const panelClass = [
    'ui-dropdown__panel',
    align === 'left' ? 'ui-dropdown__panel--left' : 'ui-dropdown__panel--right',
    open ? 'is-open' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={['ui-dropdown', className].filter(Boolean).join(' ')} ref={rootRef}>
      <div
        className="ui-dropdown__trigger"
        onClick={() => onOpenChange?.(!open)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={menuId}
      >
        {trigger}
      </div>
      <div id={menuId} className={panelClass} role="menu">
        {children}
      </div>
    </div>
  );
}

export function DropdownItem({ className = '', children, onClick, ...props }) {
  return (
    <button
      type="button"
      role="menuitem"
      className={['ui-dropdown__item', className].filter(Boolean).join(' ')}
      onClick={onClick}
      {...props}
    >
      {children}
    </button>
  );
}
