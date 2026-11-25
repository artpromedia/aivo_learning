export function trustedVerificationUrl(value: string) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password)
    throw Error("Unexpected identity provider");
  return url;
}
