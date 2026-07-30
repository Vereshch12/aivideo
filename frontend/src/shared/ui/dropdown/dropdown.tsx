import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';

export interface DropdownOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface DropdownProps {
  options: DropdownOption[];
  value?: string;
  onChange?: (value: string) => void;
  label?: string;
  placeholder?: string;
  className?: string;
}

export const Dropdown: React.FC<DropdownProps> = ({ 
  options, 
  value, 
  onChange, 
  label, 
  placeholder = 'Select an option',
  className = ''
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number; width: number } | null>(null);

  const selectedOption = options.find(option => option.value === value);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current && 
        !dropdownRef.current.contains(event.target as Node) &&
        menuRef.current &&
        !menuRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && dropdownRef.current) {
      const rect = dropdownRef.current.getBoundingClientRect();
      const scrollY = window.scrollY || window.pageYOffset;
      const scrollX = window.scrollX || window.pageXOffset;
      
      setMenuPosition({
        top: rect.bottom + scrollY + 4,
        left: rect.left + scrollX,
        width: rect.width,
      });
    } else {
      setMenuPosition(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      const handleScroll = () => {
        if (dropdownRef.current) {
          const rect = dropdownRef.current.getBoundingClientRect();
          const scrollY = window.scrollY || window.pageYOffset;
          const scrollX = window.scrollX || window.pageXOffset;
          
          setMenuPosition({
            top: rect.bottom + scrollY + 4,
            left: rect.left + scrollX,
            width: rect.width,
          });
        }
      };

      window.addEventListener('scroll', handleScroll, true);
      window.addEventListener('resize', handleScroll);
      
      return () => {
        window.removeEventListener('scroll', handleScroll, true);
        window.removeEventListener('resize', handleScroll);
      };
    }
  }, [isOpen]);

  return (
    <div 
      className={`relative ${className}`} 
      ref={dropdownRef}
      style={{
        isolation: 'isolate',
        zIndex: isOpen ? 9999 : 'auto'
      }}
    >
      {label && (
        <label className="block text-sm font-medium mb-1 text-[var(--foreground)]">
          {label}
        </label>
      )}
      <div>
        <button
          type="button"
          className="w-full flex justify-between items-center px-4 py-2 text-left bg-[var(--card-bg)] border border-[var(--border-color)] rounded-lg focus:ring-2 focus:ring-[var(--primary-500)] focus:border-[var(--primary-500)] text-[var(--foreground)] transition-all duration-200 hover:border-[var(--primary-500)]/50 hover:shadow-md active:scale-[0.98]"
          onClick={() => setIsOpen(!isOpen)}
        >
          <span className={selectedOption ? 'text-[var(--foreground)]' : 'text-[var(--text-secondary)]'}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          <svg 
            className={`w-5 h-5 text-[var(--text-secondary)] transform transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
            fill="none" 
            stroke="currentColor" 
            viewBox="0 0 24 24"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path>
          </svg>
        </button>

        {isOpen && menuPosition && typeof window !== 'undefined' && createPortal(
          <div
            ref={menuRef}
            className="fixed z-[9999] bg-[var(--card-bg)] border border-[var(--border-color)] rounded-lg shadow-2xl max-h-60 overflow-y-auto scrollbar-thin"
            style={{
              top: `${menuPosition.top}px`,
              left: `${menuPosition.left}px`,
              width: `${menuPosition.width}px`,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {options.map((option) => {
              const isSoon = option.label.includes('soon');
              const isDisabled = option.disabled;
              const isSelected = value === option.value;
              
              return (
                <button
                  key={option.value}
                  disabled={isDisabled}
                  className={`block w-full text-left px-4 py-2 transition-all duration-200 ${
                    isDisabled
                      ? 'text-[var(--text-secondary)] opacity-50 cursor-not-allowed'
                      : isSoon
                      ? isSelected
                        ? 'bg-primary-900/30 text-primary-400 hover:bg-primary-900/40 opacity-60'
                        : 'text-[var(--text-secondary)] opacity-60 hover:bg-[var(--card-bg)]/80'
                      : isSelected
                      ? 'bg-primary-900/30 text-primary-400 hover:bg-primary-900/40'
                      : 'text-[var(--foreground)] hover:bg-[var(--primary-500)]/10 hover:text-[var(--primary-500)]'
                  }`}
                  onClick={() => {
                    if (!isDisabled) {
                      onChange?.(option.value);
                      setIsOpen(false);
                    }
                  }}
                >
                  {option.label}
                </button>
              );
            })}
          </div>,
          document.body
        )}
      </div>
    </div>
  );
};