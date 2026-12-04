package com.shr.translationtoolservice.entity.vo;

import com.shr.translationtoolservice.entity.ConstantInterface;
import com.shr.translationtoolservice.entity.EntryInfoEntity;

import lombok.Getter;
import lombok.Setter;
@Setter
@Getter
public class EntryInfoReplicateCheckVO{

    public String entry = "";

    public String tag = "";

    public String comment = "";

    public String abbr = "";

    public String entrySource = "";

    public String diFileName = "";

    public String writeType = "";

    private EntryInfoReplicateCheckVO(){}


    private String normalizeStr(String str) {
        return str == null ? "" : str;
    }

    @Override
    public int hashCode() {
        final int prime = 31;
        int result = 1;
        if(writeType.equals(ConstantInterface.TS)){
            result = prime * result + ((entry == null) ? 0 : entry.hashCode());
            result = prime * result + ((tag == null) ? 0 : tag.hashCode());
            result = prime * result + ((comment == null) ? 0 : comment.hashCode());
            result = prime * result + ((entrySource == null) ? 0 : entrySource.hashCode());
            result = prime * result + ((writeType == null) ? 0 : writeType.hashCode());
        }else if(writeType.equals(ConstantInterface.DI)){
            result = prime * result + ((entry == null) ? 0 : entry.hashCode());
            result = prime * result + ((tag == null) ? 0 : tag.hashCode());
            result = prime * result + ((comment == null) ? 0 : comment.hashCode());
            result = prime * result + ((diFileName == null) ? 0 : diFileName.hashCode());
            result = prime * result + ((writeType == null) ? 0 : writeType.hashCode());
        }else{
            result = prime * result + ((entry == null) ? 0 : entry.hashCode());
            result = prime * result + ((tag == null) ? 0 : tag.hashCode());
            result = prime * result + ((comment == null) ? 0 : comment.hashCode());
            result = prime * result + ((abbr == null) ? 0 : abbr.hashCode());
            result = prime * result + ((entrySource == null) ? 0 : entrySource.hashCode());
            result = prime * result + ((diFileName == null) ? 0 : diFileName.hashCode());
            result = prime * result + ((writeType == null) ? 0 : writeType.hashCode());
        }


        return result;
    }

    @Override
    public boolean equals(Object obj) {
        if (this == obj)
            return true;
        if (obj == null)
            return false;
        if (getClass() != obj.getClass())
            return false;
        EntryInfoReplicateCheckVO other = (EntryInfoReplicateCheckVO) obj;

        if(writeType.equals(ConstantInterface.TS)){
            return this.equalsTS(obj);
        }else if(writeType.equals(ConstantInterface.DI)){
            return this.equalsDIC(obj);
        }else{
            if (entry == null) {
                if (other.entry != null)
                    return false;
            } else if (!entry.equals(other.entry))
                return false;
            if (tag == null) {
                if (other.tag != null)
                    return false;
            } else if (!tag.equals(other.tag))
                return false;
            if (comment == null) {
                if (other.comment != null)
                    return false;
            } else if (!comment.equals(other.comment))
                return false;
            if (abbr == null) {
                if (other.abbr != null)
                    return false;
            } else if (!abbr.equals(other.abbr))
                return false;

            if (entrySource == null) {
                if (other.entrySource != null)
                    return false;
            } else if (!entrySource.equals(other.entrySource))
                return false;
            if (diFileName == null) {
                if (other.diFileName != null)
                    return false;
            } else if (!diFileName.equals(other.diFileName))
                return false;
                
            return true;
        }
    }


    protected boolean equalsTS(Object obj){
        EntryInfoReplicateCheckVO other = (EntryInfoReplicateCheckVO) obj;

        if (entry == null) {
            if (other.entry != null)
                return false;
        } else if (!entry.equals(other.entry))
            return false;
        if (tag == null) {
            if (other.tag != null)
                return false;
        } else if (!tag.equals(other.tag))
            return false;
        if (comment == null) {
            if (other.comment != null)
                return false;
        } else if (!comment.equals(other.comment))
            return false;
        if (abbr == null) {
            if (other.abbr != null)
                return false;
        } else if (!abbr.equals(other.abbr))
            return false;

        if (entrySource == null) {
            if (other.entrySource != null)
                return false;
        } else if (!entrySource.equals(other.entrySource))
            return false;

        return true;
    }



    protected boolean equalsDIC(Object obj){
        EntryInfoReplicateCheckVO other = (EntryInfoReplicateCheckVO) obj;

        if (entry == null) {
            if (other.entry != null)
                return false;
        } else if (!entry.equals(other.entry))
            return false;
        if (tag == null) {
            if (other.tag != null)
                return false;
        } else if (!tag.equals(other.tag))
            return false;
        if (comment == null) {
            if (other.comment != null)
                return false;
        } else if (!comment.equals(other.comment))
            return false;
        if (abbr == null) {
            if (other.abbr != null)
                return false;
        } else if (!abbr.equals(other.abbr))
            return false;

        if (diFileName == null) {
            if (other.diFileName != null)
                return false;
        } else if (!diFileName.equals(other.diFileName))
            return false;
        return true;
    }

    public static EntryInfoReplicateCheckVO convertFrom(EntryInfoEntity t){
        if(t == null){
            return null;
        }
        EntryInfoReplicateCheckVO entryInfoReplicateCheckVO = new EntryInfoReplicateCheckVO();
        entryInfoReplicateCheckVO.setEntry(t.getEntry() == null ? "" : t.getEntry());
        entryInfoReplicateCheckVO.setTag(t.getTag() == null ? "" : t.getTag());
        entryInfoReplicateCheckVO.setComment(t.getComment() == null ? "" : t.getComment());
        entryInfoReplicateCheckVO.setAbbr(t.getAbbr() == null ? "" : t.getAbbr());
        entryInfoReplicateCheckVO.setEntrySource(t.getEntrySource() == null ? "" : t.getEntrySource());
        entryInfoReplicateCheckVO.setDiFileName(t.getDiFileName() == null ? "" : t.getDiFileName());
        entryInfoReplicateCheckVO.setWriteType(t.getWriteType() == null ? "" : t.getWriteType());
        return entryInfoReplicateCheckVO;
    }

}
