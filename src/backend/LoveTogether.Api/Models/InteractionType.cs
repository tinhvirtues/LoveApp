namespace LoveTogether.Api.Models;

public sealed class InteractionType
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Code { get; set; } = string.Empty;
    public string Label { get; set; } = string.Empty;
    public string Icon { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string DefaultMessage { get; set; } = string.Empty;
    public int SortOrder { get; set; }
    public bool IsQuickAction { get; set; }
    public bool IsActive { get; set; } = true;
}
