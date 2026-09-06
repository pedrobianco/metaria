import { forwardRef } from 'react';

interface Props {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}

const SearchBar = forwardRef<HTMLInputElement, Props>(({ value, onChange, placeholder }, ref) => (
  <input
    ref={ref}
    type="text"
    className="search-input"
    value={value}
    placeholder={placeholder}
    aria-label={placeholder}
    onChange={(e) => onChange(e.target.value)}
  />
));
SearchBar.displayName = 'SearchBar';

export default SearchBar;
