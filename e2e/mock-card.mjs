export const mockCardNumber = "4242 4242 4242 4242";
export const mockCardholder = "Agentic Wellness QA";

export async function fillMockCard(page, cardNumber = mockCardNumber) {
  await page.locator("#m-card").fill(cardNumber);
  await page.locator("#m-ccname").fill(mockCardholder);
  await page.locator("#m-exp").fill("12/34");
  await page.locator("#m-csc").fill("123");
}
