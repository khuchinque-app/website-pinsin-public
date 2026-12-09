import { isEmpty } from "./isEmpty"

type ConvertToLocaleParams = {
  amount: number
  currency_code: string
  minimumFractionDigits?: number
  maximumFractionDigits?: number
  locale?: string
}

/**
 * Rupiah uses zero decimals; other currencies keep the locale default.
 * Locale defaults to Indonesian so prices read "Rp 150.000".
 */
export const convertToLocale = ({
  amount,
  currency_code,
  minimumFractionDigits,
  maximumFractionDigits,
  locale = "id-ID",
}: ConvertToLocaleParams) => {
  if (!currency_code || isEmpty(currency_code)) {
    return amount.toString()
  }

  const isIDR = currency_code.toLowerCase() === "idr"

  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currency_code,
    minimumFractionDigits: isIDR ? 0 : minimumFractionDigits,
    maximumFractionDigits: isIDR ? 0 : maximumFractionDigits,
  }).format(amount)
}
