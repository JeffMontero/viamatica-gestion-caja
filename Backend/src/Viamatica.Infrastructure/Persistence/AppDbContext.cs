using Microsoft.EntityFrameworkCore;
using Viamatica.Domain.Common;
using Viamatica.Domain.Entities;

namespace Viamatica.Infrastructure.Persistence;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<User> Users => Set<User>();
    public DbSet<Rol> Roles => Set<Rol>();
    public DbSet<UserStatus> UserStatuses => Set<UserStatus>();
    public DbSet<Menu> Menus => Set<Menu>();
    public DbSet<RoleMenu> RoleMenus => Set<RoleMenu>();
    public DbSet<Service> Services => Set<Service>();
    public DbSet<Device> Devices => Set<Device>();
    public DbSet<Cash> Cashes => Set<Cash>();
    public DbSet<UserCash> UserCashes => Set<UserCash>();
    public DbSet<AttentionType> AttentionTypes => Set<AttentionType>();
    public DbSet<AttentionStatus> AttentionStatuses => Set<AttentionStatus>();
    public DbSet<Turn> Turns => Set<Turn>();
    public DbSet<Client> Clients => Set<Client>();
    public DbSet<Attention> Attentions => Set<Attention>();
    public DbSet<StatusContract> StatusContracts => Set<StatusContract>();
    public DbSet<MethodPayment> MethodPayments => Set<MethodPayment>();
    public DbSet<Contract> Contracts => Set<Contract>();
    public DbSet<Payment> Payments => Set<Payment>();

    [DbFunction("fn_generate_next_turn_code", "public")]
    public static string GenerateNextTurnCode(string attentionTypeId)
        => throw new NotImplementedException("Solo ejecutable dentro de consultas LINQ/EF Core.");

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // Filtro global de eliminación lógica para entidades con BaseEntity
        foreach (var entityType in modelBuilder.Model.GetEntityTypes())
        {
            if (typeof(BaseEntity).IsAssignableFrom(entityType.ClrType))
            {
                var method = typeof(AppDbContext)
                    .GetMethod(nameof(ConfigureSoftDeleteFilter), System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static)!
                    .MakeGenericMethod(entityType.ClrType);
                method.Invoke(null, new object[] { modelBuilder });
            }
        }

        modelBuilder.Entity<User>(e =>
        {
            e.ToTable("user");
            e.HasKey(x => x.UserId);
            e.Property(x => x.UserId).HasColumnName("userid");
            e.Property(x => x.Username).HasColumnName("username").HasMaxLength(20).IsRequired();
            e.Property(x => x.Email).HasColumnName("email").HasMaxLength(100).IsRequired();
            e.Property(x => x.PasswordHash).HasColumnName("passwordhash").IsRequired();
            e.Property(x => x.RolId).HasColumnName("rol_rolid");
            e.Property(x => x.UserStatusId).HasColumnName("userstatus_statusid").HasMaxLength(3);
            e.Property(x => x.IsApproved).HasColumnName("isapproved");
            e.Property(x => x.IsLocked).HasColumnName("islocked");
            e.Property(x => x.IsSessionActive).HasColumnName("issessionactive");
            e.Property(x => x.FailedAttempts).HasColumnName("failedattempts");
            e.Property(x => x.LastLogin).HasColumnName("lastlogin");
            e.Property(x => x.ResetToken).HasColumnName("resettoken");
            e.Property(x => x.ResetTokenExpires).HasColumnName("resettokenexpires");
            e.Property(x => x.CreationDate).HasColumnName("creationdate");
            e.Property(x => x.UserCreate).HasColumnName("usercreate");
            e.Property(x => x.UserApproval).HasColumnName("userapproval");
            e.Property(x => x.DateApproval).HasColumnName("dateapproval");
            e.Property(x => x.IsDeleted).HasColumnName("isdeleted");

            e.HasOne(x => x.Rol).WithMany().HasForeignKey(x => x.RolId);
            e.HasOne(x => x.UserStatus).WithMany().HasForeignKey(x => x.UserStatusId);
        });

        modelBuilder.Entity<Rol>(e =>
        {
            e.ToTable("rol");
            e.HasKey(x => x.RolId);
            e.Property(x => x.RolId).HasColumnName("rolid");
            e.Property(x => x.RolName).HasColumnName("rolname").HasMaxLength(50);
            e.Property(x => x.IsDeleted).HasColumnName("isdeleted");
        });

        modelBuilder.Entity<UserStatus>(e =>
        {
            e.ToTable("userstatus");
            e.HasKey(x => x.StatusId);
            e.Property(x => x.StatusId).HasColumnName("statusid").HasMaxLength(3);
            e.Property(x => x.Description).HasColumnName("description").HasMaxLength(50);
            e.Property(x => x.IsDeleted).HasColumnName("isdeleted");
        });

        modelBuilder.Entity<Menu>(e =>
        {
            e.ToTable("menu");
            e.HasKey(x => x.MenuId);
            e.Property(x => x.MenuId).HasColumnName("menuid");
            e.Property(x => x.Title).HasColumnName("title").HasMaxLength(80);
            e.Property(x => x.Route).HasColumnName("route").HasMaxLength(150);
            e.Property(x => x.Icon).HasColumnName("icon").HasMaxLength(50);
            e.Property(x => x.SortOrder).HasColumnName("sortorder");
            e.Property(x => x.IsDeleted).HasColumnName("isdeleted");
        });

        modelBuilder.Entity<RoleMenu>(e =>
        {
            e.ToTable("rolemenu");
            e.HasKey(x => new { x.RolId, x.MenuId });
            e.Property(x => x.RolId).HasColumnName("rolid");
            e.Property(x => x.MenuId).HasColumnName("menuid");
            e.HasOne(x => x.Rol).WithMany().HasForeignKey(x => x.RolId);
            e.HasOne(x => x.Menu).WithMany().HasForeignKey(x => x.MenuId);
        });

        modelBuilder.Entity<Service>(e =>
        {
            e.ToTable("service");
            e.HasKey(x => x.ServiceId);
            e.Property(x => x.ServiceId).HasColumnName("serviceid");
            e.Property(x => x.ServiceName).HasColumnName("servicename").HasMaxLength(100);
            e.Property(x => x.ServiceDescription).HasColumnName("servicedescription").HasMaxLength(150);
            e.Property(x => x.SpeedMbps).HasColumnName("speedmbps");
            e.Property(x => x.Price).HasColumnName("price").HasColumnType("numeric(12,2)");
            e.Property(x => x.IsDeleted).HasColumnName("isdeleted");
        });

        modelBuilder.Entity<Device>(e =>
        {
            e.ToTable("device");
            e.HasKey(x => x.DeviceId);
            e.Property(x => x.DeviceId).HasColumnName("deviceid");
            e.Property(x => x.DeviceName).HasColumnName("devicename").HasMaxLength(50);
            e.Property(x => x.ServiceId).HasColumnName("service_serviceid");
            e.Property(x => x.IsDeleted).HasColumnName("isdeleted");
            e.HasOne(x => x.Service).WithMany(s => s.Devices).HasForeignKey(x => x.ServiceId);
        });

        modelBuilder.Entity<Cash>(e =>
        {
            e.ToTable("cash");
            e.HasKey(x => x.CashId);
            e.Property(x => x.CashId).HasColumnName("cashid");
            e.Property(x => x.CashDescription).HasColumnName("cashdescription").HasMaxLength(50);
            e.Property(x => x.Active).HasColumnName("active").HasMaxLength(1);
            e.Property(x => x.ActiveUserId).HasColumnName("activeuserid");
            e.Property(x => x.IsDeleted).HasColumnName("isdeleted");
        });

        modelBuilder.Entity<UserCash>(e =>
        {
            e.ToTable("usercash");
            e.HasKey(x => new { x.UserId, x.CashId });
            e.Property(x => x.UserId).HasColumnName("user_userid");
            e.Property(x => x.CashId).HasColumnName("cash_cashid");
            e.Property(x => x.IsDeleted).HasColumnName("isdeleted");
            e.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId);
            e.HasOne(x => x.Cash).WithMany().HasForeignKey(x => x.CashId);
        });

        modelBuilder.Entity<AttentionType>(e =>
        {
            e.ToTable("attentiontype");
            e.HasKey(x => x.AttentionTypeId);
            e.Property(x => x.AttentionTypeId).HasColumnName("attentiontypeid").HasMaxLength(3);
            e.Property(x => x.Prefix).HasColumnName("prefix").HasMaxLength(2);
            e.Property(x => x.Description).HasColumnName("description").HasMaxLength(100);
            e.Property(x => x.IsDeleted).HasColumnName("isdeleted");
        });

        modelBuilder.Entity<AttentionStatus>(e =>
        {
            e.ToTable("attentionstatus");
            e.HasKey(x => x.StatusId);
            e.Property(x => x.StatusId).HasColumnName("statusid");
            e.Property(x => x.Description).HasColumnName("description").HasMaxLength(30);
            e.Property(x => x.IsDeleted).HasColumnName("isdeleted");
        });

        modelBuilder.Entity<Turn>(e =>
        {
            e.ToTable("turn");
            e.HasKey(x => x.TurnId);
            e.Property(x => x.TurnId).HasColumnName("turnid");
            e.Property(x => x.Description).HasColumnName("description").HasMaxLength(7);
            e.Property(x => x.Date).HasColumnName("date");
            e.Property(x => x.CashId).HasColumnName("cash_cashid");
            e.Property(x => x.UserGestorId).HasColumnName("usergestorid");
            e.Property(x => x.UserCajeroId).HasColumnName("usercajeroid");
            e.Property(x => x.AttentionTypeId).HasColumnName("attentiontype_attentiontypeid").HasMaxLength(3);
            e.Property(x => x.AttentionStatusId).HasColumnName("attentionstatus_statusid");
            e.Property(x => x.IsDeleted).HasColumnName("isdeleted");

            e.HasOne(x => x.Cash).WithMany().HasForeignKey(x => x.CashId);
            e.HasOne(x => x.AttentionType).WithMany().HasForeignKey(x => x.AttentionTypeId);
            e.HasOne(x => x.AttentionStatus).WithMany().HasForeignKey(x => x.AttentionStatusId);
        });

        modelBuilder.Entity<Client>(e =>
        {
            e.ToTable("client");
            e.HasKey(x => x.ClientId);
            e.Property(x => x.ClientId).HasColumnName("clientid");
            e.Property(x => x.Name).HasColumnName("name").HasMaxLength(50);
            e.Property(x => x.LastName).HasColumnName("lastname").HasMaxLength(50);
            e.Property(x => x.Identification).HasColumnName("identification").HasMaxLength(13);
            e.Property(x => x.Email).HasColumnName("email").HasMaxLength(120);
            e.Property(x => x.PhoneNumber).HasColumnName("phonenumber").HasMaxLength(13);
            e.Property(x => x.Address).HasColumnName("address").HasMaxLength(100);
            e.Property(x => x.ReferenceAddress).HasColumnName("referenceaddress").HasMaxLength(100);
            e.Property(x => x.IsActive).HasColumnName("isactive");
            e.Property(x => x.IsDeleted).HasColumnName("isdeleted");
        });

        modelBuilder.Entity<Attention>(e =>
        {
            e.ToTable("attention");
            e.HasKey(x => x.AttentionId);
            e.Property(x => x.AttentionId).HasColumnName("attentionid");
            e.Property(x => x.TurnId).HasColumnName("turn_turnid");
            e.Property(x => x.ClientId).HasColumnName("client_clientid");
            e.Property(x => x.AttentionTypeId).HasColumnName("attentiontype_attentiontypeid").HasMaxLength(3);
            e.Property(x => x.AttentionStatusId).HasColumnName("attentionstatus_statusid");
            e.Property(x => x.CreatedAt).HasColumnName("createdat");
            e.Property(x => x.IsDeleted).HasColumnName("isdeleted");

            e.HasOne(x => x.Turn).WithMany().HasForeignKey(x => x.TurnId);
            e.HasOne(x => x.Client).WithMany().HasForeignKey(x => x.ClientId);
        });

        modelBuilder.Entity<StatusContract>(e =>
        {
            e.ToTable("statuscontract");
            e.HasKey(x => x.StatusId);
            e.Property(x => x.StatusId).HasColumnName("statusid").HasMaxLength(3);
            e.Property(x => x.Description).HasColumnName("description").HasMaxLength(50);
            e.Property(x => x.IsDeleted).HasColumnName("isdeleted");
        });

        modelBuilder.Entity<MethodPayment>(e =>
        {
            e.ToTable("methodpayment");
            e.HasKey(x => x.MethodPaymentId);
            e.Property(x => x.MethodPaymentId).HasColumnName("methodpaymentid");
            e.Property(x => x.Description).HasColumnName("description").HasMaxLength(50);
            e.Property(x => x.IsDeleted).HasColumnName("isdeleted");
        });

        modelBuilder.Entity<Contract>(e =>
        {
            e.ToTable("contract");
            e.HasKey(x => x.ContractId);
            e.Property(x => x.ContractId).HasColumnName("contractid");
            e.Property(x => x.StartDate).HasColumnName("startdate");
            e.Property(x => x.EndDate).HasColumnName("enddate");
            e.Property(x => x.ServiceId).HasColumnName("service_serviceid");
            e.Property(x => x.StatusContractId).HasColumnName("statuscontract_statusid").HasMaxLength(3);
            e.Property(x => x.ClientId).HasColumnName("client_clientid");
            e.Property(x => x.MethodPaymentId).HasColumnName("methodpayment_methodpaymentid");
            e.Property(x => x.ParentContractId).HasColumnName("parentcontractid");
            e.Property(x => x.IsDeleted).HasColumnName("isdeleted");

            e.HasOne(x => x.Service).WithMany().HasForeignKey(x => x.ServiceId);
            e.HasOne(x => x.StatusContract).WithMany().HasForeignKey(x => x.StatusContractId);
            e.HasOne(x => x.Client).WithMany().HasForeignKey(x => x.ClientId);
            e.HasOne(x => x.MethodPayment).WithMany().HasForeignKey(x => x.MethodPaymentId);
        });

        modelBuilder.Entity<Payment>(e =>
        {
            e.ToTable("payments");
            e.HasKey(x => x.PaymentId);
            e.Property(x => x.PaymentId).HasColumnName("paymentid");
            e.Property(x => x.PaymentDate).HasColumnName("paymentdate");
            e.Property(x => x.Amount).HasColumnName("amount").HasColumnType("numeric(12,2)");
            e.Property(x => x.ClientId).HasColumnName("client_clientid");
            e.Property(x => x.ContractId).HasColumnName("contract_contractid");
            e.Property(x => x.IsDeleted).HasColumnName("isdeleted");

            e.HasOne(x => x.Client).WithMany().HasForeignKey(x => x.ClientId);
            e.HasOne(x => x.Contract).WithMany().HasForeignKey(x => x.ContractId);
        });
    }

    private static void ConfigureSoftDeleteFilter<TEntity>(ModelBuilder modelBuilder) where TEntity : BaseEntity
    {
        modelBuilder.Entity<TEntity>().HasQueryFilter(e => !e.IsDeleted);
    }
}