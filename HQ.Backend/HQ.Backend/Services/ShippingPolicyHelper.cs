namespace HQ.Backend.Services
{
    public static class ShippingPolicyHelper
    {
        public const decimal FreeShippingThreshold = 500_000m;
        public const decimal FlatShippingFee = 30_000m;

        public static decimal CalculateShippingFee(decimal subtotal)
        {
            if (subtotal <= 0m) return 0m;
            return subtotal >= FreeShippingThreshold ? 0m : FlatShippingFee;
        }
    }
}
