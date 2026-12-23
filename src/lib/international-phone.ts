import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberWithError,
  type CountryCode,
} from "libphonenumber-js/max";
const names = new Intl.DisplayNames(["en"], { type: "region" });
export const countries = getCountries()
  .map((code) => ({
    code,
    name: names.of(code) ?? code,
    dial: "+" + getCountryCallingCode(code),
  }))
  .sort((a, b) => a.name.localeCompare(b.name));
export function countryCode(value: unknown): CountryCode {
  if (typeof value !== "string" || !countries.some((c) => c.code === value))
    throw Error("Choose a valid country.");
  return value as CountryCode;
}
export function internationalPhone(
  value: unknown,
  phoneCountry: unknown,
): string {
  const country = countryCode(phoneCountry);
  if (
    typeof value !== "string" ||
    value.length > 40 ||
    !/^\+?[\d ()-]+$/.test(value.trim())
  )
    throw Error("Enter a valid international phone number.");
  const phone = parsePhoneNumberWithError(value.trim(), {
    defaultCountry: country,
    extract: false,
  });
  if (
    !phone.isValid() ||
    phone.ext ||
    phone.countryCallingCode !== getCountryCallingCode(country)
  )
    throw Error("Check the phone number and dialing code.");
  return phone.number;
}
export function nationalPhoneDisplay(
  value: string,
  phoneCountry: string,
): string {
  if (!value.startsWith("+")) return value;
  try {
    const country = countryCode(phoneCountry);
    const phone = parsePhoneNumberWithError(value, {
      defaultCountry: country,
      extract: false,
    });
    return phone.isValid() &&
      phone.countryCallingCode === getCountryCallingCode(country)
      ? String(phone.nationalNumber)
      : value;
  } catch {
    return value;
  }
}
