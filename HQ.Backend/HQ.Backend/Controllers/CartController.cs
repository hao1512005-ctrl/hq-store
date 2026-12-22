using HQ.Backend.Data;
using HQ.Backend.DTOs;
using HQ.Backend.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

namespace HQ.Backend.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class CartController : ControllerBase
    {
        private readonly AppDbContext _context;

        public CartController(AppDbContext context) { _context = context; }

        private int? GetCurrentUserId()
        {
            var claim = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return int.TryParse(claim, out var id) ? id : null;
        }

        [HttpPost("add")]
        public async Task<IActionResult> AddToCart([FromBody] AddToCartRequest request)
        {
            var currentUserId = GetCurrentUserId();
            if (!User.IsInRole("Admin") && (!currentUserId.HasValue || (request.UserId > 0 && request.UserId != currentUserId.Value)))
            {
                return Forbid();
            }

            if (request.Quantity <= 0)
                return BadRequest(new { message = "Số lượng phải lớn hơn 0!" });

            int effectiveUserId = currentUserId ?? request.UserId;

            var variant = await _context.ProductVariants.FindAsync(request.VariantId);
            if (variant == null) return NotFound(new { message = "Sản phẩm không tồn tại!" });

            var cart = await _context.Carts.FirstOrDefaultAsync(c => c.UserId == effectiveUserId);
            if (cart == null)
            {
                cart = new Cart { UserId = effectiveUserId };
                _context.Carts.Add(cart);
                await _context.SaveChangesAsync();
            }

            var existingItem = await _context.CartItems
                .FirstOrDefaultAsync(ci => ci.CartId == cart.Id && ci.VariantId == request.VariantId);

            int totalRequested = (existingItem?.Quantity ?? 0) + request.Quantity;
            if (variant.StockQuantity < totalRequested)
            {
                return BadRequest(new
                {
                    message = $"Số lượng trong kho không đủ! Hiện còn {variant.StockQuantity} sản phẩm (trong giỏ đã có {existingItem?.Quantity ?? 0})."
                });
            }

            if (existingItem != null)
            {
                existingItem.Quantity = totalRequested;
            }
            else
            {
                var newItem = new CartItem
                {
                    CartId = cart.Id,
                    VariantId = request.VariantId,
                    Quantity = request.Quantity
                };
                _context.CartItems.Add(newItem);
            }

            await _context.SaveChangesAsync();
            return Ok(new { message = "Đã thêm vào giỏ hàng!" });
        }

        [HttpPut("update/{cartItemId}")]
        public async Task<IActionResult> UpdateCartItemQuantity(int cartItemId, [FromBody] UpdateCartItemRequest request)
        {
            if (request == null || request.Quantity <= 0)
                return BadRequest(new { message = "Số lượng phải lớn hơn 0!" });

            var cartItem = await _context.CartItems.FindAsync(cartItemId);
            if (cartItem == null)
                return NotFound(new { message = "Sản phẩm trong giỏ hàng không tồn tại!" });

            var cart = await _context.Carts.FindAsync(cartItem.CartId);
            var currentUserId = GetCurrentUserId();
            if (cart == null || (!User.IsInRole("Admin") && (!currentUserId.HasValue || cart.UserId != currentUserId.Value)))
            {
                return Forbid();
            }

            var variant = await _context.ProductVariants.FindAsync(cartItem.VariantId);
            if (variant == null)
                return NotFound(new { message = "Sản phẩm không tồn tại!" });

            if (variant.StockQuantity < request.Quantity)
            {
                return BadRequest(new { message = $"Số lượng trong kho không đủ! Chỉ còn {variant.StockQuantity} sản phẩm." });
            }

            cartItem.Quantity = request.Quantity;
            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Cập nhật số lượng thành công!",
                quantity = cartItem.Quantity,
                stockQuantity = variant.StockQuantity
            });
        }

        [HttpPut("change-variant/{cartItemId}")]
        public async Task<IActionResult> ChangeCartItemVariant(int cartItemId, [FromBody] ChangeCartVariantRequest request)
        {
            if (request == null || request.NewVariantId <= 0)
                return BadRequest(new { message = "Phân loại sản phẩm mới không hợp lệ!" });

            var cartItem = await _context.CartItems.FindAsync(cartItemId);
            if (cartItem == null)
                return NotFound(new { message = "Sản phẩm trong giỏ hàng không tồn tại!" });

            var cart = await _context.Carts.FindAsync(cartItem.CartId);
            var currentUserId = GetCurrentUserId();
            if (cart == null || (!User.IsInRole("Admin") && (!currentUserId.HasValue || cart.UserId != currentUserId.Value)))
            {
                return Forbid();
            }

            var currentVariant = await _context.ProductVariants.FindAsync(cartItem.VariantId);
            var newVariant = await _context.ProductVariants.FindAsync(request.NewVariantId);
            if (currentVariant == null || newVariant == null)
                return NotFound(new { message = "Phân loại sản phẩm không tồn tại!" });

            if (currentVariant.ProductId != newVariant.ProductId)
                return BadRequest(new { message = "Không thể chuyển sang phân loại của sản phẩm khác!" });

            if (cartItem.VariantId == newVariant.Id)
            {
                return Ok(new
                {
                    message = "Phân loại không thay đổi.",
                    merged = false,
                    targetCartItemId = cartItem.Id,
                    quantity = cartItem.Quantity,
                    variantId = newVariant.Id,
                    stockQuantity = newVariant.StockQuantity
                });
            }

            var duplicateItem = await _context.CartItems
                .FirstOrDefaultAsync(ci =>
                    ci.CartId == cart.Id &&
                    ci.VariantId == newVariant.Id &&
                    ci.Id != cartItem.Id);

            if (duplicateItem != null)
            {
                var mergedQuantity = duplicateItem.Quantity + cartItem.Quantity;
                if (newVariant.StockQuantity < mergedQuantity)
                {
                    return BadRequest(new
                    {
                        message = $"Số lượng trong kho không đủ để gộp! Hiện còn {newVariant.StockQuantity} sản phẩm (trong giỏ đã có {duplicateItem.Quantity})."
                    });
                }

                duplicateItem.Quantity = mergedQuantity;
                _context.CartItems.Remove(cartItem);
                await _context.SaveChangesAsync();

                return Ok(new
                {
                    message = "Đã gộp sản phẩm trùng và tăng số lượng thành công!",
                    merged = true,
                    targetCartItemId = duplicateItem.Id,
                    removedCartItemId = cartItem.Id,
                    quantity = duplicateItem.Quantity,
                    variantId = newVariant.Id,
                    stockQuantity = newVariant.StockQuantity
                });
            }

            if (newVariant.StockQuantity < cartItem.Quantity)
            {
                return BadRequest(new
                {
                    message = $"Phân bản đã chọn chỉ còn {newVariant.StockQuantity} sản phẩm trong kho."
                });
            }

            cartItem.VariantId = newVariant.Id;
            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Đã cập nhật phân loại sản phẩm!",
                merged = false,
                targetCartItemId = cartItem.Id,
                quantity = cartItem.Quantity,
                variantId = newVariant.Id,
                stockQuantity = newVariant.StockQuantity
            });
        }

        [HttpGet("{userId}")]
        public async Task<IActionResult> GetCart(int userId)
        {
            var currentUserId = GetCurrentUserId();
            if (!User.IsInRole("Admin") && (!currentUserId.HasValue || currentUserId.Value != userId))
            {
                return Forbid();
            }

            var cartData = await _context.Carts
                .Where(c => c.UserId == userId)
                .Select(c => new
                {
                    CartId = c.Id,
                    Items = _context.CartItems
                        .Where(ci => ci.CartId == c.Id)
                        .Join(_context.ProductVariants, ci => ci.VariantId, v => v.Id, (ci, v) => new { ci, v })
                        .Join(_context.Products, joined => joined.v.ProductId, p => p.Id, (joined, p) => new
                        {
                            Id = joined.ci.Id,
                            VariantId = joined.v.Id,
                            ProductId = p.Id,
                            ProductName = p.Name,
                            Size = joined.v.Size,
                            Color = joined.v.Color,
                            Price = joined.v.Price,
                            Quantity = joined.ci.Quantity,
                            Total = joined.v.Price * joined.ci.Quantity,
                            Image = p.ImageUrl,
                            StockQuantity = joined.v.StockQuantity,
                            AvailableVariants = _context.ProductVariants
                                .Where(pv => pv.ProductId == p.Id)
                                .Select(pv => new
                                {
                                    pv.Id,
                                    pv.Size,
                                    pv.Color,
                                    pv.Price,
                                    pv.StockQuantity
                                })
                                .ToList()
                        }).ToList()
                })
                .FirstOrDefaultAsync();

            return Ok(cartData);
        }

        [HttpGet("checkout/{userId}")]
        public async Task<IActionResult> GetCheckout(int userId)
        {
            var currentUserId = GetCurrentUserId();
            if (!User.IsInRole("Admin") && (!currentUserId.HasValue || currentUserId.Value != userId))
            {
                return Forbid();
            }

            var user = await _context.Users.FindAsync(userId);
            if (user == null)
                return NotFound(new { message = "Người dùng không tồn tại!" });

            var cartData = await _context.Carts
                .Where(c => c.UserId == userId)
                .Select(c => new
                {
                    CartId = c.Id,
                    Items = _context.CartItems
                        .Where(ci => ci.CartId == c.Id)
                        .Join(_context.ProductVariants, ci => ci.VariantId, v => v.Id, (ci, v) => new { ci, v })
                        .Join(_context.Products, joined => joined.v.ProductId, p => p.Id, (joined, p) => new
                        {
                            Id = joined.ci.Id,
                            VariantId = joined.v.Id,
                            ProductId = p.Id,
                            ProductName = p.Name,
                            Size = joined.v.Size,
                            Color = joined.v.Color,
                            Price = joined.v.Price,
                            Quantity = joined.ci.Quantity,
                            Total = joined.v.Price * joined.ci.Quantity,
                            Image = p.ImageUrl,
                            StockQuantity = joined.v.StockQuantity,
                            AvailableVariants = _context.ProductVariants
                                .Where(pv => pv.ProductId == p.Id)
                                .Select(pv => new
                                {
                                    pv.Id,
                                    pv.Size,
                                    pv.Color,
                                    pv.Price,
                                    pv.StockQuantity
                                })
                                .ToList()
                        }).ToList()
                })
                .FirstOrDefaultAsync();

            if (cartData == null)
            {
                return Ok(new
                {
                    cartId = 0,
                    user = new
                    {
                        fullName = user.FullName,
                        email = user.Email,
                        phone = user.Phone,
                        address = user.Address
                    },
                    items = new object[] { }
                });
            }

            return Ok(new
            {
                cartId = cartData.CartId,
                user = new
                {
                    fullName = user.FullName,
                    email = user.Email,
                    phone = user.Phone,
                    address = user.Address
                },
                items = cartData.Items
            });
        }

        [HttpDelete("remove/{cartItemId}")]
        public async Task<IActionResult> RemoveFromCart(int cartItemId)
        {
            var cartItem = await _context.CartItems.FindAsync(cartItemId);
            if (cartItem == null)
                return NotFound(new { message = "Sản phẩm trong giỏ hàng không tồn tại!" });

            var cart = await _context.Carts.FindAsync(cartItem.CartId);
            var currentUserId = GetCurrentUserId();
            if (cart == null || (!User.IsInRole("Admin") && (!currentUserId.HasValue || cart.UserId != currentUserId.Value)))
            {
                return Forbid();
            }

            _context.CartItems.Remove(cartItem);
            await _context.SaveChangesAsync();

            return Ok(new { message = "Xóa sản phẩm khỏi giỏ hàng thành công!" });
        }
    }
}
