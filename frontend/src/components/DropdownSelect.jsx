import { useEffect, useId, useMemo, useRef, useState } from "react";

function DropdownSelect({
  options,
  value,
  onChange,
  ariaLabel = "Select option",
  placeholder = "Select",
  disabled = false,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const listboxId = useId();

  const selectedOption = useMemo(
    () => options.find((option) => option.value === value) || null,
    [options, value],
  );

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) {
      const estimatedMenuHeight = Math.min(320, options.length * 44 + 12);
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      setOpenUpward(spaceBelow < estimatedMenuHeight && spaceAbove > spaceBelow);
    }

    const optionButtons = rootRef.current?.querySelectorAll("[data-dropdown-option='true']");
    if (!optionButtons?.length) {
      return undefined;
    }

    const selectedIndex = Math.max(
      0,
      options.findIndex((option) => option.value === value),
    );
    optionButtons[selectedIndex]?.focus();
    return undefined;
  }, [isOpen, options, value]);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    function closeIfOutside(event) {
      if (!rootRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    }

    function closeOnEscape(event) {
      if (event.key === "Escape") {
        setIsOpen(false);
        buttonRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", closeIfOutside);
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.removeEventListener("pointerdown", closeIfOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen]);

  function commitSelection(nextValue) {
    onChange(nextValue);
    setIsOpen(false);
    buttonRef.current?.focus();
  }

  function handleTriggerKeyDown(event) {
    if (disabled) {
      return;
    }

    if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setIsOpen(true);
    }
  }

  function handleOptionKeyDown(event, index) {
    const optionButtons = rootRef.current?.querySelectorAll("[data-dropdown-option='true']");
    if (!optionButtons?.length) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      const nextIndex = Math.min(optionButtons.length - 1, index + 1);
      optionButtons[nextIndex]?.focus();
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      const nextIndex = Math.max(0, index - 1);
      optionButtons[nextIndex]?.focus();
      return;
    }

    if (event.key === "Home") {
      event.preventDefault();
      optionButtons[0]?.focus();
      return;
    }

    if (event.key === "End") {
      event.preventDefault();
      optionButtons[optionButtons.length - 1]?.focus();
    }
  }

  return (
    <div className={`dropdown-field${isOpen ? " is-open" : ""}`} ref={rootRef}>
      <button
        aria-controls={listboxId}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        className={`dropdown-trigger${isOpen ? " is-open" : ""}`}
        disabled={disabled}
        onClick={() => setIsOpen((currentOpen) => !currentOpen)}
        onKeyDown={handleTriggerKeyDown}
        ref={buttonRef}
        type="button"
      >
        <span className="dropdown-trigger-label">{selectedOption?.label || placeholder}</span>
        <span aria-hidden="true" className="dropdown-trigger-caret">
          ▾
        </span>
      </button>

      {isOpen ? (
        <>
          <button
            aria-hidden="true"
            className="dropdown-backdrop"
            onClick={() => setIsOpen(false)}
            tabIndex={-1}
            type="button"
          />

          <div
            className={`dropdown-menu${openUpward ? " is-open-upward" : ""}`}
            id={listboxId}
            role="listbox"
          >
            {options.map((option, index) => {
              const isSelected = option.value === value;
              return (
                <button
                  aria-selected={isSelected}
                  className={`dropdown-option${isSelected ? " is-selected" : ""}`}
                  data-dropdown-option="true"
                  key={option.value}
                  onClick={() => commitSelection(option.value)}
                  onKeyDown={(event) => handleOptionKeyDown(event, index)}
                  role="option"
                  type="button"
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </>
      ) : null}
    </div>
  );
}

export default DropdownSelect;
