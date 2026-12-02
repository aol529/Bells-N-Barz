-- =========================================================================
-- 129: the starting retailer agreement (sql/128 contract_templates).
-- Admins edit the template in the staff portal; each retailer's contract
-- starts as a copy with the {{placeholders}} filled in, and can then be
-- changed for that retailer before it's sent.
--
-- This wording is a plain-language starting point written for the gym, not
-- legal advice. Have a Kenyan advocate read it before the first retailer
-- signs.
-- =========================================================================

insert into public.contract_templates (title, body)
select 'Retailer Agreement', $body$
# Retailer Agreement

**Between:** Bell(e)s n' Barz ("the Gym")
**And:** {{retailer_name}} ("the Retailer"), represented by {{contact_name}}
**Date:** {{date}}

## 1. What this agreement is for
The Retailer sells its products to the Gym's members and visitors through the Bell(e)s n' Barz website and app ("the Shop"). The Gym runs the Shop, takes payment from buyers and pays the Retailer what it is owed under this agreement.

## 2. Listing products
2.1 The Retailer adds its products in "My shop" with true, complete details: name, price in Kenyan shillings, photos, size or weight, ingredients where relevant, and stock.
2.2 A new product, or a change to a live one, goes on sale only after the Gym approves it. The Gym may refuse or remove any product without giving a reason, for example one it considers unsafe, unsuitable for a gym, or wrongly described.
2.3 The Retailer keeps stock figures accurate and takes a product off sale when it can't supply it.

## 3. Prices and payment
3.1 Prices are set by the Retailer in Kenyan shillings and include any VAT or other tax that applies.
3.2 Buyers pay the Gym (M-Pesa Paybill or as the Shop shows). The Gym collects this money on the Retailer's behalf.
3.3 An order counts as a sale once the Gym has confirmed the buyer's payment.

## 4. Commission
4.1 The Gym keeps a commission of **{{commission}}%** of the price of each item sold, not counting any delivery fee the Retailer charges for delivering it itself.
4.2 The Gym may change the commission with 30 days' written notice. The new rate applies only to orders placed after that date.

## 5. Payouts
5.1 The Gym pays the Retailer what it is owed **{{payout_schedule}}** by M-Pesa to **{{payout_phone}}**, or another account the Retailer gives in writing.
5.2 The Retailer can see every sale, the commission on it and every payout in "My shop" at any time. Any disagreement about a statement must be raised within 30 days of the payout.
5.3 The Gym may hold back money for an order that is in dispute or being refunded, until it is settled.

## 6. Getting orders to buyers
6.1 For each product the Retailer chooses: collection at the Gym, delivery by the Retailer, or both.
6.2 **Collection:** the Retailer brings a paid order to the Gym within 3 days and marks it "ready" in My shop. The Gym keeps it safe for collection but is not responsible for the goods beyond reasonable care.
6.3 **Delivery by the Retailer:** the Retailer delivers within the time it states on the product, at its own cost and risk, and marks it "sent" and then "done".
6.4 If an order can't be supplied, the Retailer tells the Gym at once so the buyer can be refunded.

## 7. Quality, safety and the law
7.1 The Retailer is responsible for its products: that they are genuine, safe, as described, within their expiry date, and legal to sell in Kenya, including any approval or standard mark that applies (for example from KEBS or, for anything sold as a medicine or health product, the Pharmacy and Poisons Board).
7.2 Supplements must not contain substances banned by the World Anti-Doping Agency or under Kenyan law, and must be labelled truthfully.
7.3 The Retailer will make good any loss the Gym suffers because a product was unsafe, illegal, counterfeit or wrongly described.

## 8. Returns and refunds
8.1 A buyer who receives a faulty, wrong or damaged item, or nothing, is refunded in full. The cost (the price, any delivery fee and the commission on it) is taken from the Retailer's next payout.
8.2 Other returns follow the policy the Retailer states on the product, and at least what Kenyan consumer law requires.

## 9. Buyers' information
9.1 The Retailer receives a buyer's first name, and for deliveries the address and phone number. It uses them only to fulfil that order, keeps them safe, does not market to buyers or pass their details on, and deletes them when no longer needed, as the Data Protection Act, 2019 requires.

## 10. Names and photos
10.1 Each side may show the other's name and logo in the Shop for the purpose of this agreement. The Retailer confirms it has the right to use the photos and text it uploads.

## 11. Taxes and records
11.1 Each side is responsible for its own taxes and records. The Gym's commission is the Gym's income; the rest of the sale is the Retailer's.

## 12. Ending the agreement
12.1 Either side may end this agreement with 30 days' written notice (a message in the app or by email counts).
12.2 The Gym may pause the Retailer's shop or end the agreement at once if the Retailer breaks it seriously, for example by selling unsafe or illegal goods or by not supplying paid orders.
12.3 Paid orders are still supplied, and the Gym still pays what is owed, after the agreement ends.

## 13. General
13.1 This agreement is the whole agreement between the Gym and the Retailer about the Shop. Changes must be in writing and signed by both, including by signing in the app.
13.2 If there's a disagreement, both sides will first try to settle it by talking. This agreement is governed by the laws of Kenya.
13.3 Signing in the app (typed name and drawn signature) is how both sides sign this agreement. A printed copy signed by hand is equally valid.
$body$
where not exists (select 1 from public.contract_templates);
