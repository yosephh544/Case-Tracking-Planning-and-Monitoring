using PM_Case_Managemnt_API.Models.Case;

namespace PM_Case_Managemnt_API.Services.CaseMGMT;

// A tenant's service areas held in memory (a few hundred rows), for walking up the hierarchy.
public sealed class ServiceAreaTree(IEnumerable<ServiceArea> areas)
{
    private readonly Dictionary<Guid, ServiceArea> byId = areas.ToDictionary(a => a.Id);

    public IEnumerable<ServiceArea> All => byId.Values;

    public bool Contains(Guid id) => byId.ContainsKey(id);

    // The area itself, then its parent, up to the top. Stops at a cycle, which updates refuse anyway.
    public IEnumerable<ServiceArea> Lineage(Guid id)
    {
        var seen = new HashSet<Guid>();
        for (var area = byId.GetValueOrDefault(id); area is not null && seen.Add(area.Id);
             area = area.ParentId is { } parentId ? byId.GetValueOrDefault(parentId) : null)
            yield return area;
    }

    // Names from the top down, e.g. ["Bole", "Woreda 03"].
    public IReadOnlyList<string> Path(Guid id) => Lineage(id).Reverse().Select(a => a.Name).ToList();

    public string Label(Guid id) => string.Join(" › ", Path(id));

    // Offered at registration only while the area and every area above it are active.
    public bool IsSelectable(Guid id) => Contains(id) && Lineage(id).All(a => a.IsActive);

    // The nearest unit set on the area or above it.
    public Guid? ServingUnitId(Guid id) => Lineage(id).FirstOrDefault(a => a.OrgUnitId is not null)?.OrgUnitId;
}
