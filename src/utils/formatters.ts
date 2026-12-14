/**
 * Formatting Utilities for Currency, Dates, and Text
 */

/**
 * Format number into Indian Rupee (₹) currency string
 */
export const formatCurrency = (amount: number | string | undefined | null): string => {
  if (amount === undefined || amount === null || isNaN(Number(amount))) {
    return '₹0.00';
  }
  const num = Number(amount);
  return '₹' + num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

/**
 * Format currency without decimals for compact displays.
 * Numbers >= 1000 are formatted with a 'k' suffix (e.g. ₹12.34k)
 */
export const formatCompactCurrency = (amount: number | string | undefined | null): string => {
  if (amount === undefined || amount === null || isNaN(Number(amount))) {
    return '₹0';
  }
  const num = Number(amount);
  if (Math.abs(num) >= 1000) {
    return '₹' + parseFloat((num / 1000).toFixed(2)) + 'k';
  }
  return '₹' + Math.round(num).toLocaleString('en-IN');
};

/**
 * Format currency to always have a 'k' suffix, divided by 1000 (e.g. ₹0.5k)
 */
export const formatAlwaysKCurrency = (amount: number | string | undefined | null): string => {
  if (amount === undefined || amount === null || isNaN(Number(amount))) {
    return '₹0k';
  }
  const num = Number(amount);
  if (num === 0) return '₹0k';
  return '₹' + parseFloat((num / 1000).toFixed(2)) + 'k';
};

/**
 * Format number to always have a 'k' suffix, divided by 1000 (e.g. 0.5k)
 */
export const formatAlwaysKNumber = (amount: number | string | undefined | null): string => {
  if (amount === undefined || amount === null || isNaN(Number(amount))) {
    return '0k';
  }
  const num = Number(amount);
  if (num === 0) return '0k';
  return parseFloat((num / 1000).toFixed(2)) + 'k';
};

/**
 * Format number with 'k' suffix if >= 1000 (e.g. 12.34k)
 */
export const formatKNumber = (amount: number | string | undefined | null): string => {
  if (amount === undefined || amount === null || isNaN(Number(amount))) {
    return '0';
  }
  const num = Number(amount);
  if (Math.abs(num) >= 1000) {
    return parseFloat((num / 1000).toFixed(2)) + 'k';
  }
  return Math.round(num).toLocaleString('en-IN');
};

/**
 * Format ISO date string into readable Date string e.g. "24 Sep 2026"
 */
export const formatDate = (isoString?: string): string => {
  if (!isoString) return '--';
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return isoString;

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = date.getDate().toString().padStart(2, '0');
  const month = months[date.getMonth()];
  const year = date.getFullYear();

  return `${day} ${month} ${year}`;
};

/**
 * Format ISO date string into 12-hour Time string e.g. "11:45 AM"
 */
export const formatTime = (isoString?: string): string => {
  if (!isoString) return '--';
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return isoString;

  let hours = date.getHours();
  const minutes = date.getMinutes().toString().padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12; // 0 becomes 12

  return `${hours.toString().padStart(2, '0')}:${minutes} ${ampm}`;
};

/**
 * Format full date & time e.g. "24 Sep 2026, 11:45 AM"
 */
export const formatDateTime = (isoString?: string): string => {
  if (!isoString) return '--';
  return `${formatDate(isoString)}, ${formatTime(isoString)}`;
};

/**
 * Mask mobile number for privacy e.g. "+91 98765 *****"
 */
export const maskMobile = (mobile?: string): string => {
  if (!mobile) return '';
  const clean = mobile.replace(/\s+/g, '');
  if (clean.length >= 10) {
    const start = clean.slice(0, 5);
    return `${start} *****`;
  }
  return mobile;
};

/**
 * Calculate discount amount and final amount for preview display
 */
export const computeDiscountBreakdown = (
  fuelAmount: number,
  discountPercentage: number
): {
  discountAmount: number;
  finalAmount: number;
} => {
  if (isNaN(fuelAmount) || fuelAmount <= 0) {
    return { discountAmount: 0, finalAmount: 0 };
  }
  const pct = Math.max(0, Math.min(100, discountPercentage));
  const discountAmount = Number(((fuelAmount * pct) / 100).toFixed(2));
  const finalAmount = Number((fuelAmount - discountAmount).toFixed(2));

  return { discountAmount, finalAmount };
};

/**
 * Format a single shift clock value (24h "06:00", "14:30:00", ISO timestamp, or "06:00 AM")
 * into a clean 12-hour clock string like "06:00 AM".
 */
export const formatShiftClock = (value?: string | null): string => {
  if (!value) return '';
  const trimmed = String(value).trim();
  if (!trimmed) return '';

  if (/\b(am|pm)\b/i.test(trimmed)) {
    return trimmed.replace(/\b(am|pm)\b/i, m => m.toUpperCase());
  }

  const hhmm = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (hhmm) {
    let hours = parseInt(hhmm[1], 10);
    const minutes = hhmm[2];
    if (hours >= 0 && hours <= 23) {
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12 || 12;
      return `${hours.toString().padStart(2, '0')}:${minutes} ${ampm}`;
    }
  }

  if (trimmed.includes('T')) {
    const parsed = new Date(trimmed);
    if (!isNaN(parsed.getTime())) {
      return formatTime(trimmed);
    }
  }

  return trimmed;
};

/**
 * Extract normalized Shift Name and Shift Timing from a WorkerUser API object.
 * Supports string or nested shift objects, combined strings ("Morning (06:00 AM - 02:00 PM)"),
 * explicit shiftTime/shiftTiming fields, or startTime/endTime pairs from GET /worker-app/profile.
 */
export const getWorkerShiftDetails = (
  user: any
): { shiftName: string | null; shiftTime: string | null } => {
  if (!user) {
    return { shiftName: null, shiftTime: null };
  }

  const shiftObj =
    typeof user.shift === 'object' && user.shift !== null
      ? user.shift
      : typeof user.shiftDetails === 'object' && user.shiftDetails !== null
      ? user.shiftDetails
      : null;

  let rawName: string =
    (typeof user.shift === 'string' ? user.shift.trim() : '') ||
    shiftObj?.name ||
    shiftObj?.shiftName ||
    shiftObj?.title ||
    shiftObj?.type ||
    user.shiftName ||
    user.shift_name ||
    user.shiftType ||
    user.shift_type ||
    user.assignedShift ||
    user.assigned_shift ||
    '';
  rawName = String(rawName || '').trim();

  let rawTime: string =
    user.shiftTime ||
    user.shift_time ||
    user.shiftTiming ||
    user.shift_timing ||
    user.shiftHours ||
    user.shift_hours ||
    user.timing ||
    user.dutyTime ||
    user.duty_time ||
    shiftObj?.shiftTime ||
    shiftObj?.shiftTiming ||
    shiftObj?.time ||
    shiftObj?.timing ||
    shiftObj?.hours ||
    '';
  rawTime = String(rawTime || '').trim();

  if (!rawTime) {
    const start =
      user.shiftStartTime ||
      user.shift_start_time ||
      user.shiftStart ||
      user.startTime ||
      user.start_time ||
      shiftObj?.startTime ||
      shiftObj?.start_time ||
      shiftObj?.shiftStartTime ||
      shiftObj?.start ||
      '';
    const end =
      user.shiftEndTime ||
      user.shift_end_time ||
      user.shiftEnd ||
      user.endTime ||
      user.end_time ||
      shiftObj?.endTime ||
      shiftObj?.end_time ||
      shiftObj?.shiftEndTime ||
      shiftObj?.end ||
      '';

    if (start && end) {
      rawTime = `${formatShiftClock(String(start))} - ${formatShiftClock(String(end))}`;
    } else if (start) {
      rawTime = `From ${formatShiftClock(String(start))}`;
    }
  }

  // Split combined strings like "Morning (06:00 AM - 02:00 PM)" or "Morning - 06:00 to 14:00"
  if (rawName && !rawTime) {
    const parenMatch = rawName.match(/^(.+?)\s*\(([^)]*\d[^)]*)\)\s*$/);
    if (parenMatch) {
      rawName = parenMatch[1].trim();
      rawTime = parenMatch[2].trim();
    } else {
      const inlineMatch = rawName.match(
        /^([A-Za-z\s]+?)\s*[-|:]\s*(\d{1,2}(?::\d{2})?\s*(?:AM|PM|am|pm)?\s*(?:-|to|–)\s*\d{1,2}(?::\d{2})?\s*(?:AM|PM|am|pm)?)\s*$/
      );
      if (inlineMatch) {
        rawName = inlineMatch[1].trim();
        rawTime = inlineMatch[2].trim();
      }
    }
  }

  // Format raw 24h range e.g. "06:00 - 14:00" -> "06:00 AM - 02:00 PM"
  if (rawTime) {
    const range24 = rawTime.match(
      /^(\d{1,2}:\d{2}(?::\d{2})?)\s*(?:-|to|–)\s*(\d{1,2}:\d{2}(?::\d{2})?)$/i
    );
    if (range24) {
      rawTime = `${formatShiftClock(range24[1])} - ${formatShiftClock(range24[2])}`;
    }
  }

  // Normalize ALL_CAPS enum strings like "MORNING" or "MORNING_SHIFT" -> "Morning" / "Morning Shift"
  if (rawName && /^[A-Z_]+$/.test(rawName)) {
    rawName = rawName
      .split('_')
      .filter(Boolean)
      .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(' ');
  }

  return {
    shiftName: rawName || null,
    shiftTime: rawTime || null,
  };
};
