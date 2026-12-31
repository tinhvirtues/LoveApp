using LoveTogether.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace LoveTogether.Api.Data;

public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<Couple> Couples => Set<Couple>();
    public DbSet<Interaction> Interactions => Set<Interaction>();
    public DbSet<InteractionType> InteractionTypes => Set<InteractionType>();
    public DbSet<WebPushSubscription> WebPushSubscriptions => Set<WebPushSubscription>();
    public DbSet<Moment> Moments => Set<Moment>();
    public DbSet<DiaryEntry> DiaryEntries => Set<DiaryEntry>();
    public DbSet<LovePlace> LovePlaces => Set<LovePlace>();
    public DbSet<LovePlaceDiaryLink> LovePlaceDiaryLinks => Set<LovePlaceDiaryLink>();
    public DbSet<LovePlaceMomentLink> LovePlaceMomentLinks => Set<LovePlaceMomentLink>();
    public DbSet<ScheduledGift> ScheduledGifts => Set<ScheduledGift>();
    public DbSet<NewYearGreeting> NewYearGreetings => Set<NewYearGreeting>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<ScheduledGift>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.Kind)
                .HasMaxLength(20).IsRequired();

            entity.Property(x => x.Presentation)
                .HasMaxLength(20).IsRequired();

            entity.Property(x => x.Theme)
                .HasMaxLength(20).IsRequired();

            entity.Property(x => x.Message)
                .HasMaxLength(500).IsRequired();

            entity.Property(x => x.Status)
                .HasMaxLength(20).IsRequired();

            entity.HasIndex(x => x.SendAtUtc);
            entity.HasIndex(x => x.ReceiverId);

            entity.HasOne(x => x.Couple)
                .WithMany()
                .HasForeignKey(x => x.CoupleId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(x => x.Sender)
                .WithMany()
                .HasForeignKey(x => x.SenderId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(x => x.Receiver)
                .WithMany()
                .HasForeignKey(x => x.ReceiverId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<User>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => x.Username).IsUnique();
            entity.Property(x => x.Username).HasMaxLength(50).IsRequired();
            entity.Property(x => x.PasswordHash).HasMaxLength(500).IsRequired();
            entity.Property(x => x.DisplayName).HasMaxLength(100).IsRequired();
            entity.Property(x => x.Avatar).HasMaxLength(255).IsRequired();
        });

        modelBuilder.Entity<Couple>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.SiteName).HasMaxLength(100).IsRequired();
            entity.Property(x => x.HeaderText).HasMaxLength(200).IsRequired();
            entity.Property(x => x.HeroTitle).HasMaxLength(300).IsRequired();
            entity.Property(x => x.LoveQuote).HasMaxLength(500).IsRequired();
            entity.Property(x => x.SidebarNote).HasMaxLength(300).IsRequired();
            entity.Property(x => x.BackgroundImageUrl).HasMaxLength(1000);
            entity.Property(x => x.BackgroundMusicUrl).HasMaxLength(1000);
            entity.HasOne(x => x.User1).WithMany().HasForeignKey(x => x.User1Id).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(x => x.User2).WithMany().HasForeignKey(x => x.User2Id).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<InteractionType>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => x.Code).IsUnique();
            entity.Property(x => x.Code).HasMaxLength(30).IsRequired();
            entity.Property(x => x.Label).HasMaxLength(100).IsRequired();
            entity.Property(x => x.Icon).HasMaxLength(50).IsRequired();
            entity.Property(x => x.Description).HasMaxLength(300).IsRequired();
            entity.Property(x => x.DefaultMessage).HasMaxLength(500).IsRequired();
        });

        modelBuilder.Entity<Interaction>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => new { x.CoupleId, x.CreatedAt });
            entity.HasIndex(x => new { x.ReceiverId, x.IsRead });
            entity.Property(x => x.Type).HasMaxLength(30).IsRequired();
            entity.Property(x => x.Message).HasMaxLength(500).IsRequired();
            entity.HasOne(x => x.Couple).WithMany().HasForeignKey(x => x.CoupleId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.Sender).WithMany().HasForeignKey(x => x.SenderId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(x => x.Receiver).WithMany().HasForeignKey(x => x.ReceiverId).OnDelete(DeleteBehavior.Restrict);
            entity.HasIndex(x => x.ScheduledGiftId).IsUnique().HasFilter("\"ScheduledGiftId\" IS NOT NULL");
        });

        modelBuilder.Entity<DiaryEntry>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Title).HasMaxLength(120).IsRequired();
            entity.Property(x => x.Content).HasColumnType("text").IsRequired();
            entity.Property(x => x.Mood).HasMaxLength(20).IsRequired();
            entity.Property(x => x.DiaryDate).HasColumnType("date");
            entity.HasIndex(x => new { x.CoupleId, x.DiaryDate, x.CreatedAt, x.Id })
                .IsDescending(false, true, true, true);
            entity.HasOne(x => x.Couple)
                .WithMany()
                .HasForeignKey(x => x.CoupleId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.CreatedBy)
                .WithMany()
                .HasForeignKey(x => x.CreatedById)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<Moment>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => new { x.CoupleId, x.MomentDate, x.CreatedAt })
                .IsDescending(false, true, true);
            entity.Property(x => x.ImageUrl).HasMaxLength(1000).IsRequired();
            entity.Property(x => x.Caption).HasMaxLength(1000).IsRequired();
            entity.Property(x => x.MomentDate).HasColumnType("date");
            entity.HasOne(x => x.Couple)
                .WithMany()
                .HasForeignKey(x => x.CoupleId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.CreatedBy)
                .WithMany()
                .HasForeignKey(x => x.CreatedById)
                .OnDelete(DeleteBehavior.Restrict);
            entity.Property(x => x.ThumbnailUrl).HasMaxLength(1000);
        });

        modelBuilder.Entity<LovePlace>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Name).HasMaxLength(120).IsRequired();
            entity.Property(x => x.Address).HasMaxLength(350).IsRequired();
            entity.Property(x => x.Status).HasMaxLength(20).IsRequired();
            entity.Property(x => x.Category).HasMaxLength(25).IsRequired();
            entity.Property(x => x.Note).HasColumnType("text").IsRequired();
            entity.Property(x => x.MemoryDate).HasColumnType("date");
            entity.HasIndex(x => new { x.CoupleId, x.CreatedAt });
            entity.HasOne(x => x.Couple).WithMany().HasForeignKey(x => x.CoupleId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.CreatedBy).WithMany().HasForeignKey(x => x.CreatedById)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<LovePlaceDiaryLink>(entity =>
        {
            entity.HasKey(x => new { x.LovePlaceId, x.DiaryEntryId });
            entity.HasIndex(x => x.DiaryEntryId);
            entity.HasOne(x => x.LovePlace).WithMany(x => x.DiaryLinks)
                .HasForeignKey(x => x.LovePlaceId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.DiaryEntry).WithMany()
                .HasForeignKey(x => x.DiaryEntryId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<LovePlaceMomentLink>(entity =>
        {
            entity.HasKey(x => new { x.LovePlaceId, x.MomentId });
            entity.HasIndex(x => x.MomentId);
            entity.HasOne(x => x.LovePlace).WithMany(x => x.MomentLinks)
                .HasForeignKey(x => x.LovePlaceId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(x => x.Moment).WithMany()
                .HasForeignKey(x => x.MomentId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<WebPushSubscription>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => x.EndpointHash).IsUnique();
            entity.HasIndex(x => x.UserId);
            entity.Property(x => x.Endpoint).HasMaxLength(4000).IsRequired();
            entity.Property(x => x.EndpointHash).HasMaxLength(64).IsRequired();
            entity.Property(x => x.P256dh).HasMaxLength(500).IsRequired();
            entity.Property(x => x.Auth).HasMaxLength(500).IsRequired();
            entity.Property(x => x.UserAgent).HasMaxLength(500);
            entity.HasOne(x => x.User)
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<NewYearGreeting>(entity =>
        {
            entity.HasKey(x => x.Id);
            entity.HasIndex(x => x.CoupleId).IsUnique();
            entity.Property(x => x.MenuLabel).HasMaxLength(40).IsRequired();
            entity.Property(x => x.MenuIcon).HasMaxLength(16).IsRequired();
            entity.Property(x => x.EventType).HasMaxLength(30).IsRequired();
            entity.Property(x => x.YearLabel).HasMaxLength(20).IsRequired();
            entity.Property(x => x.Title).HasMaxLength(200).IsRequired();
            entity.Property(x => x.Subtitle).HasMaxLength(300).IsRequired();
            entity.Property(x => x.SenderDisplayName).HasMaxLength(100).IsRequired();
            entity.Property(x => x.ReceiverDisplayName).HasMaxLength(100).IsRequired();
            entity.Property(x => x.LetterBody).HasColumnType("text").IsRequired();
            entity.Property(x => x.Signature).HasMaxLength(200).IsRequired();
            entity.Property(x => x.HighlightTitle).HasMaxLength(300).IsRequired();
            entity.Property(x => x.FireworkSubline).HasMaxLength(500).IsRequired();
            entity.Property(x => x.FireworkTheme).HasMaxLength(30).IsRequired();
            entity.Property(x => x.WishesJson).HasColumnType("text").IsRequired();
            entity.Property(x => x.PhotosJson).HasColumnType("text").IsRequired();
            entity.Property(x => x.LuckyEnvelopesJson).HasColumnType("text").IsRequired();
            entity.Property(x => x.LanternsJson).HasColumnType("text").IsRequired();
            entity.HasOne(x => x.Couple)
                .WithMany()
                .HasForeignKey(x => x.CoupleId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }
}
